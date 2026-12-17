-- =============================================================================
-- Migration 000100: Core Identity, Workspaces, Memberships & Settings
-- Target Engine: PostgreSQL 17 on Hosted Supabase
-- Tables:
--   1. public.user_profiles
--   2. public.businesses
--   3. public.business_memberships
--   4. public.business_settings
--   5. public.sku_sequences
-- Helpers & RPCs:
--   - public.set_updated_at()
--   - public.handle_new_user() + auth.users trigger + backfill
--   - public.is_business_member(uuid)
--   - public.has_business_role(uuid, text[])
--   - public.create_business_workspace(...) (extended in 000300 to seed default theme)
--   - public.set_default_business(uuid)
--   - public.update_business(uuid, jsonb)
--   - public.update_business_settings(uuid, jsonb)
--   - public.list_business_members(uuid)
--   - public.manage_business_membership(...)
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Shared Timestamp Trigger Helper
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_updated_at()
  RETURNS trigger
  LANGUAGE plpgsql
  SET search_path TO 'pg_catalog', 'public'
AS $$
BEGIN
  NEW.updated_at := pg_catalog.clock_timestamp();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_updated_at() TO postgres, service_role;

-- ---------------------------------------------------------------------------
-- 2. public.user_profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------------

CREATE TABLE public.user_profiles (
  id                  uuid        NOT NULL,
  email               text        NOT NULL,
  full_name           text        NOT NULL DEFAULT '',
  avatar_url          text,
  default_business_id uuid,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT user_profiles_pkey PRIMARY KEY (id),
  CONSTRAINT user_profiles_id_fkey
    FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE,
  CONSTRAINT user_profiles_email_not_blank_check
    CHECK (btrim(email) <> '')
);

ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_user_profiles_default_business_id
  ON public.user_profiles (default_business_id);

CREATE OR REPLACE FUNCTION public.protect_user_profile_immutable_fields()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'user_profiles.id is immutable' USING ERRCODE = '42501';
  END IF;

  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'user_profiles.created_at is immutable' USING ERRCODE = '42501';
  END IF;

  IF current_setting('app.profile_rpc_active', true) IS DISTINCT FROM 'true' THEN
    IF NEW.email IS DISTINCT FROM OLD.email THEN
      RAISE EXCEPTION 'user_profiles.email cannot be modified directly' USING ERRCODE = '42501';
    END IF;

    -- Allow FK ON DELETE SET NULL to clear default_business_id, but block direct non-null writes
    IF NEW.default_business_id IS DISTINCT FROM OLD.default_business_id
       AND NEW.default_business_id IS NOT NULL THEN
      RAISE EXCEPTION 'default_business_id must be updated via set_default_business()' USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_user_profile_immutable_fields() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.protect_user_profile_immutable_fields() TO postgres, service_role;

DROP TRIGGER IF EXISTS trg_user_profiles_protect_immutable ON public.user_profiles;
CREATE TRIGGER trg_user_profiles_protect_immutable
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_user_profile_immutable_fields();

DROP TRIGGER IF EXISTS trg_user_profiles_updated_at ON public.user_profiles;
CREATE TRIGGER trg_user_profiles_updated_at
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE POLICY "Users can view own profile"
  ON public.user_profiles
  FOR SELECT
  TO authenticated
  USING (id = (SELECT auth.uid()));

CREATE POLICY "Users can update own profile"
  ON public.user_profiles
  FOR UPDATE
  TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

REVOKE ALL ON TABLE public.user_profiles FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.user_profiles TO postgres, service_role;
GRANT SELECT ON TABLE public.user_profiles TO authenticated;
GRANT UPDATE (full_name, avatar_url) ON TABLE public.user_profiles TO authenticated;

-- Auto-create user_profiles row on auth.users signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  v_email     text;
  v_full_name text;
  v_avatar    text;
BEGIN
  v_email := COALESCE(
    NULLIF(btrim(COALESCE(NEW.email, '')), ''),
    NEW.id::text || '@user.local'
  );
  v_full_name := COALESCE(
    NULLIF(btrim(COALESCE(NEW.raw_user_meta_data->>'full_name', '')), ''),
    NULLIF(btrim(COALESCE(NEW.raw_user_meta_data->>'name', '')), ''),
    ''
  );
  v_avatar := NULLIF(btrim(COALESCE(NEW.raw_user_meta_data->>'avatar_url', '')), '');

  PERFORM set_config('app.profile_rpc_active', 'true', true);

  INSERT INTO public.user_profiles (id, email, full_name, avatar_url)
  VALUES (NEW.id, v_email, v_full_name, v_avatar)
  ON CONFLICT (id) DO UPDATE
    SET email      = EXCLUDED.email,
        full_name  = CASE
          WHEN btrim(public.user_profiles.full_name) = '' THEN EXCLUDED.full_name
          ELSE public.user_profiles.full_name
        END,
        avatar_url = COALESCE(public.user_profiles.avatar_url, EXCLUDED.avatar_url);

  PERFORM set_config('app.profile_rpc_active', 'false', true);

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO postgres, service_role;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Backfill profiles for any pre-existing auth.users rows
INSERT INTO public.user_profiles (id, email, full_name, avatar_url)
SELECT
  u.id,
  COALESCE(NULLIF(btrim(COALESCE(u.email, '')), ''), u.id::text || '@user.local'),
  COALESCE(
    NULLIF(btrim(COALESCE(u.raw_user_meta_data->>'full_name', '')), ''),
    NULLIF(btrim(COALESCE(u.raw_user_meta_data->>'name', '')), ''),
    ''
  ),
  NULLIF(btrim(COALESCE(u.raw_user_meta_data->>'avatar_url', '')), '')
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 3. public.businesses (Tenant Root)
-- ---------------------------------------------------------------------------

CREATE TABLE public.businesses (
  id                  uuid        NOT NULL DEFAULT gen_random_uuid(),
  name                text        NOT NULL,
  slug                text        NOT NULL,
  legal_name          text        NOT NULL,
  tagline             text,
  address_line1       text,
  address_line2       text,
  city                text,
  state               text,
  postal_code         text,
  country             text        NOT NULL DEFAULT 'India',
  phone               text,
  email               text,
  website             text,
  tax_id              text,
  pan                 text,
  state_code          text,
  bank_name           text,
  bank_account_name   text,
  bank_account_number text,
  bank_routing_code   text,
  upi_id              text,
  is_active           boolean     NOT NULL DEFAULT true,
  created_by          uuid        NOT NULL,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT businesses_pkey PRIMARY KEY (id),
  CONSTRAINT businesses_slug_key UNIQUE (slug),
  CONSTRAINT businesses_created_by_fkey
    FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE RESTRICT,
  CONSTRAINT businesses_slug_format_check
    CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  CONSTRAINT businesses_name_not_blank_check
    CHECK (btrim(name) <> '' AND btrim(legal_name) <> ''),
  CONSTRAINT businesses_country_not_blank_check
    CHECK (btrim(country) <> '')
);

ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_businesses_created_by
  ON public.businesses (created_by);

DROP TRIGGER IF EXISTS trg_businesses_updated_at ON public.businesses;
CREATE TRIGGER trg_businesses_updated_at
  BEFORE UPDATE ON public.businesses
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

REVOKE ALL ON TABLE public.businesses FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.businesses TO postgres, service_role;
GRANT SELECT ON TABLE public.businesses TO authenticated;

-- Wire user_profiles.default_business_id FK now that businesses exists
ALTER TABLE public.user_profiles
  ADD CONSTRAINT user_profiles_default_business_fkey
  FOREIGN KEY (default_business_id) REFERENCES public.businesses(id) ON DELETE SET NULL;

-- ---------------------------------------------------------------------------
-- 4. public.business_memberships (Workspace RBAC)
-- ---------------------------------------------------------------------------

CREATE TABLE public.business_memberships (
  id          uuid        NOT NULL DEFAULT gen_random_uuid(),
  business_id uuid        NOT NULL,
  user_id     uuid        NOT NULL,
  role        text        NOT NULL,
  status      text        NOT NULL DEFAULT 'active',
  invited_by  uuid,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT business_memberships_pkey PRIMARY KEY (id),
  CONSTRAINT business_memberships_business_user_key UNIQUE (business_id, user_id),
  CONSTRAINT business_memberships_business_fkey
    FOREIGN KEY (business_id) REFERENCES public.businesses(id) ON DELETE CASCADE,
  CONSTRAINT business_memberships_user_fkey
    FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE RESTRICT,
  CONSTRAINT business_memberships_invited_by_fkey
    FOREIGN KEY (invited_by) REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT business_memberships_role_check
    CHECK (role IN ('owner', 'admin', 'staff')),
  CONSTRAINT business_memberships_status_check
    CHECK (status IN ('active', 'invited', 'suspended'))
);

ALTER TABLE public.business_memberships ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_business_memberships_user_id
  ON public.business_memberships (user_id);

CREATE INDEX idx_business_memberships_user_active
  ON public.business_memberships (user_id, business_id)
  WHERE status = 'active';

CREATE INDEX idx_business_memberships_business_role
  ON public.business_memberships (business_id, role)
  WHERE status = 'active';

CREATE INDEX idx_business_memberships_invited_by
  ON public.business_memberships (invited_by);

-- Defense-in-depth trigger: enforce last active owner invariant and immutable keys
CREATE OR REPLACE FUNCTION public.enforce_business_membership_invariants()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  v_other_owners integer;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.business_id IS DISTINCT FROM OLD.business_id
       OR NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'business_memberships identity columns cannot be modified'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF OLD.role = 'owner' AND OLD.status = 'active' THEN
    IF TG_OP = 'DELETE'
       OR NEW.role IS DISTINCT FROM 'owner'
       OR NEW.status IS DISTINCT FROM 'active' THEN
      -- Allow ON DELETE CASCADE when parent business row is already gone
      IF TG_OP = 'DELETE' AND NOT EXISTS (
        SELECT 1 FROM public.businesses WHERE id = OLD.business_id
      ) THEN
        RETURN OLD;
      END IF;

      SELECT count(*)
      INTO v_other_owners
      FROM public.business_memberships
      WHERE business_id = OLD.business_id
        AND role = 'owner'
        AND status = 'active'
        AND id <> OLD.id;

      IF v_other_owners = 0 THEN
        RAISE EXCEPTION 'A business must retain at least one active owner'
          USING ERRCODE = '22023';
      END IF;
    END IF;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_business_membership_invariants() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enforce_business_membership_invariants() TO postgres, service_role;

DROP TRIGGER IF EXISTS trg_business_memberships_invariants ON public.business_memberships;
CREATE TRIGGER trg_business_memberships_invariants
  BEFORE UPDATE OR DELETE ON public.business_memberships
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_business_membership_invariants();

DROP TRIGGER IF EXISTS trg_business_memberships_updated_at ON public.business_memberships;
CREATE TRIGGER trg_business_memberships_updated_at
  BEFORE UPDATE ON public.business_memberships
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

REVOKE ALL ON TABLE public.business_memberships FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.business_memberships TO postgres, service_role;
GRANT SELECT ON TABLE public.business_memberships TO authenticated;

-- ---------------------------------------------------------------------------
-- 5. Membership Helper Functions (SECURITY DEFINER) & RLS Policies
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_business_member(p_business_id uuid)
  RETURNS boolean
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.business_memberships bm
    JOIN public.businesses b ON b.id = bm.business_id
    WHERE bm.business_id = p_business_id
      AND bm.user_id = (SELECT auth.uid())
      AND bm.status = 'active'
      AND b.is_active = true
  );
$$;

REVOKE ALL ON FUNCTION public.is_business_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_business_member(uuid) TO authenticated, service_role, postgres;

CREATE OR REPLACE FUNCTION public.has_business_role(p_business_id uuid, p_roles text[])
  RETURNS boolean
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.business_memberships bm
    JOIN public.businesses b ON b.id = bm.business_id
    WHERE bm.business_id = p_business_id
      AND bm.user_id = (SELECT auth.uid())
      AND bm.status = 'active'
      AND b.is_active = true
      AND bm.role = ANY(p_roles)
  );
$$;

REVOKE ALL ON FUNCTION public.has_business_role(uuid, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_business_role(uuid, text[]) TO authenticated, service_role, postgres;

CREATE POLICY "Members can view active businesses"
  ON public.businesses
  FOR SELECT
  TO authenticated
  USING (public.is_business_member(id));

CREATE POLICY "Members can view own or managed memberships"
  ON public.business_memberships
  FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR public.has_business_role(business_id, ARRAY['owner', 'admin'])
  );

-- ---------------------------------------------------------------------------
-- 6. public.business_settings (1:1 Operational Config)
-- ---------------------------------------------------------------------------

CREATE TABLE public.business_settings (
  id                            uuid         NOT NULL DEFAULT gen_random_uuid(),
  business_id                   uuid         NOT NULL,
  sku_prefix                    text         NOT NULL DEFAULT 'SKU-',
  invoice_prefix                text         NOT NULL DEFAULT 'INV',
  financial_year_type           text         NOT NULL DEFAULT 'apr_mar',
  currency_code                 text         NOT NULL DEFAULT 'INR',
  currency_locale               text         NOT NULL DEFAULT 'en-IN',
  is_tax_registered             boolean      NOT NULL DEFAULT false,
  tax_enabled                   boolean      NOT NULL DEFAULT false,
  tax_confirmed_with_accountant boolean      NOT NULL DEFAULT false,
  tax_label                     text         NOT NULL DEFAULT 'GST',
  default_tax_rate              numeric(5,2) NOT NULL DEFAULT 0,
  default_terms                 text,
  default_footer                text,
  created_at                    timestamptz  NOT NULL DEFAULT now(),
  updated_at                    timestamptz  NOT NULL DEFAULT now(),

  CONSTRAINT business_settings_pkey PRIMARY KEY (id),
  CONSTRAINT business_settings_business_id_key UNIQUE (business_id),
  CONSTRAINT business_settings_business_fkey
    FOREIGN KEY (business_id) REFERENCES public.businesses(id) ON DELETE CASCADE,
  CONSTRAINT business_settings_sku_prefix_check
    CHECK (btrim(sku_prefix) <> '' AND sku_prefix = btrim(sku_prefix) AND sku_prefix !~ '\s' AND length(sku_prefix) <= 12),
  CONSTRAINT business_settings_invoice_prefix_check
    CHECK (btrim(invoice_prefix) <> '' AND invoice_prefix = btrim(invoice_prefix) AND invoice_prefix !~ '[\s/]' AND length(invoice_prefix) <= 12),
  CONSTRAINT business_settings_fy_type_check
    CHECK (financial_year_type IN ('apr_mar', 'jan_dec')),
  CONSTRAINT business_settings_currency_code_check
    CHECK (currency_code ~ '^[A-Z]{3}$'),
  CONSTRAINT business_settings_currency_locale_check
    CHECK (btrim(currency_locale) <> ''),
  CONSTRAINT business_settings_tax_label_check
    CHECK (btrim(tax_label) <> ''),
  CONSTRAINT business_settings_default_tax_rate_check
    CHECK (default_tax_rate >= 0 AND default_tax_rate <= 100),
  CONSTRAINT business_settings_tax_registered_check
    CHECK (is_tax_registered = true OR tax_enabled = false),
  CONSTRAINT business_settings_tax_accountant_check
    CHECK (tax_confirmed_with_accountant = true OR tax_enabled = false)
);

ALTER TABLE public.business_settings ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_business_settings_updated_at ON public.business_settings;
CREATE TRIGGER trg_business_settings_updated_at
  BEFORE UPDATE ON public.business_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE POLICY "Members can view business settings"
  ON public.business_settings
  FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

REVOKE ALL ON TABLE public.business_settings FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.business_settings TO postgres, service_role;
GRANT SELECT ON TABLE public.business_settings TO authenticated;

-- ---------------------------------------------------------------------------
-- 7. public.sku_sequences (1:1 SKU Counter, Locked Internal Only)
-- ---------------------------------------------------------------------------

CREATE TABLE public.sku_sequences (
  business_id uuid        NOT NULL,
  last_number bigint      NOT NULL DEFAULT 0,
  updated_at  timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT sku_sequences_pkey PRIMARY KEY (business_id),
  CONSTRAINT sku_sequences_business_fkey
    FOREIGN KEY (business_id) REFERENCES public.businesses(id) ON DELETE CASCADE,
  CONSTRAINT sku_sequences_last_number_check CHECK (last_number >= 0)
);

ALTER TABLE public.sku_sequences ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_sku_sequences_updated_at ON public.sku_sequences;
CREATE TRIGGER trg_sku_sequences_updated_at
  BEFORE UPDATE ON public.sku_sequences
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

REVOKE ALL ON TABLE public.sku_sequences FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.sku_sequences TO postgres, service_role;

-- ---------------------------------------------------------------------------
-- 8. Core Workspace & Membership RPCs
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.create_business_workspace(
  p_name                text,
  p_legal_name          text DEFAULT NULL,
  p_slug                text DEFAULT NULL,
  p_currency_code       text DEFAULT 'INR',
  p_financial_year_type text DEFAULT 'apr_mar',
  p_sku_prefix          text DEFAULT 'SKU-',
  p_invoice_prefix      text DEFAULT 'INV'
)
  RETURNS public.businesses
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  v_user_id         uuid;
  v_clean_name      text;
  v_clean_legal     text;
  v_clean_slug      text;
  v_base_slug       text;
  v_currency_code   text;
  v_currency_locale text;
  v_fy_type         text;
  v_sku_prefix      text;
  v_invoice_prefix  text;
  v_business        public.businesses;
  v_attempt         integer := 0;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  v_clean_name := NULLIF(btrim(COALESCE(p_name, '')), '');
  IF v_clean_name IS NULL THEN
    RAISE EXCEPTION 'Business name is required' USING ERRCODE = '22023';
  END IF;

  v_clean_legal := COALESCE(NULLIF(btrim(COALESCE(p_legal_name, '')), ''), v_clean_name);

  v_currency_code := upper(btrim(COALESCE(NULLIF(btrim(COALESCE(p_currency_code, '')), ''), 'INR')));
  IF v_currency_code !~ '^[A-Z]{3}$' THEN
    RAISE EXCEPTION 'currency_code must be a 3-letter ISO code' USING ERRCODE = '22023';
  END IF;

  v_currency_locale := CASE v_currency_code
    WHEN 'INR' THEN 'en-IN'
    WHEN 'USD' THEN 'en-US'
    WHEN 'EUR' THEN 'en-IE'
    WHEN 'GBP' THEN 'en-GB'
    ELSE 'en-US'
  END;

  v_fy_type := COALESCE(NULLIF(btrim(COALESCE(p_financial_year_type, '')), ''), 'apr_mar');
  IF v_fy_type NOT IN ('apr_mar', 'jan_dec') THEN
    RAISE EXCEPTION 'financial_year_type must be apr_mar or jan_dec' USING ERRCODE = '22023';
  END IF;

  v_sku_prefix := COALESCE(NULLIF(btrim(COALESCE(p_sku_prefix, '')), ''), 'SKU-');
  IF v_sku_prefix ~ '\s' OR length(v_sku_prefix) > 12 THEN
    RAISE EXCEPTION 'sku_prefix must not contain whitespace and must be <= 12 characters'
      USING ERRCODE = '22023';
  END IF;

  v_invoice_prefix := COALESCE(NULLIF(btrim(COALESCE(p_invoice_prefix, '')), ''), 'INV');
  IF v_invoice_prefix ~ '[\s/]' OR length(v_invoice_prefix) > 12 THEN
    RAISE EXCEPTION 'invoice_prefix must not contain whitespace or "/" and must be <= 12 characters'
      USING ERRCODE = '22023';
  END IF;

  -- Resolve or generate unique workspace slug
  v_clean_slug := NULLIF(lower(btrim(COALESCE(p_slug, ''))), '');
  IF v_clean_slug IS NOT NULL THEN
    IF v_clean_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' THEN
      RAISE EXCEPTION 'slug must contain only lowercase letters, numbers, and hyphens'
        USING ERRCODE = '22023';
    END IF;
    IF EXISTS (SELECT 1 FROM public.businesses WHERE slug = v_clean_slug) THEN
      RAISE EXCEPTION 'Workspace slug "%" is already in use', v_clean_slug
        USING ERRCODE = '23505';
    END IF;
  ELSE
    v_base_slug := regexp_replace(lower(v_clean_name), '[^a-z0-9]+', '-', 'g');
    v_base_slug := trim(BOTH '-' FROM v_base_slug);
    IF v_base_slug = '' THEN
      v_base_slug := 'workspace';
    END IF;
    v_base_slug := left(v_base_slug, 48);
    v_base_slug := trim(BOTH '-' FROM v_base_slug);
    IF v_base_slug = '' THEN
      v_base_slug := 'workspace';
    END IF;

    v_clean_slug := v_base_slug;
    WHILE EXISTS (SELECT 1 FROM public.businesses WHERE slug = v_clean_slug) LOOP
      v_attempt := v_attempt + 1;
      IF v_attempt > 20 THEN
        RAISE EXCEPTION 'Unable to generate a unique workspace slug' USING ERRCODE = '23505';
      END IF;
      v_clean_slug := v_base_slug || '-' || substr(md5(gen_random_uuid()::text), 1, 6);
    END LOOP;
  END IF;

  -- Defensive user_profiles ensure
  INSERT INTO public.user_profiles (id, email, full_name)
  SELECT
    u.id,
    COALESCE(NULLIF(btrim(COALESCE(u.email, '')), ''), u.id::text || '@user.local'),
    COALESCE(NULLIF(btrim(COALESCE(u.raw_user_meta_data->>'full_name', '')), ''), '')
  FROM auth.users u
  WHERE u.id = v_user_id
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.businesses (name, slug, legal_name, created_by)
  VALUES (v_clean_name, v_clean_slug, v_clean_legal, v_user_id)
  RETURNING * INTO v_business;

  INSERT INTO public.business_memberships (business_id, user_id, role, status, invited_by)
  VALUES (v_business.id, v_user_id, 'owner', 'active', v_user_id);

  INSERT INTO public.business_settings (
    business_id,
    sku_prefix,
    invoice_prefix,
    financial_year_type,
    currency_code,
    currency_locale
  )
  VALUES (
    v_business.id,
    v_sku_prefix,
    v_invoice_prefix,
    v_fy_type,
    v_currency_code,
    v_currency_locale
  );

  INSERT INTO public.sku_sequences (business_id, last_number)
  VALUES (v_business.id, 0);

  PERFORM set_config('app.profile_rpc_active', 'true', true);
  UPDATE public.user_profiles
  SET default_business_id = v_business.id
  WHERE id = v_user_id
    AND default_business_id IS NULL;
  PERFORM set_config('app.profile_rpc_active', 'false', true);

  RETURN v_business;
END;
$$;

REVOKE ALL ON FUNCTION public.create_business_workspace(text, text, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_business_workspace(text, text, text, text, text, text, text) TO authenticated, service_role, postgres;

CREATE OR REPLACE FUNCTION public.set_default_business(
  p_business_id uuid
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  v_user_id uuid;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_business_id IS NULL THEN
    RAISE EXCEPTION 'business_id is required' USING ERRCODE = '22023';
  END IF;

  IF NOT public.is_business_member(p_business_id) THEN
    RAISE EXCEPTION 'Active membership in this workspace is required' USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('app.profile_rpc_active', 'true', true);
  UPDATE public.user_profiles
  SET default_business_id = p_business_id
  WHERE id = v_user_id;
  PERFORM set_config('app.profile_rpc_active', 'false', true);

  RETURN p_business_id;
END;
$$;

REVOKE ALL ON FUNCTION public.set_default_business(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_default_business(uuid) TO authenticated, service_role, postgres;

-- Owner-only workspace identity & banking update
CREATE OR REPLACE FUNCTION public.update_business(
  p_business_id uuid,
  p_payload     jsonb
)
  RETURNS public.businesses
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  v_user_id        uuid;
  v_existing       public.businesses;
  v_settings       public.business_settings;
  v_updated        public.businesses;
  v_new_name       text;
  v_new_legal_name text;
  v_new_country    text;
  v_new_tax_id     text;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_business_id IS NULL THEN
    RAISE EXCEPTION 'business_id is required' USING ERRCODE = '22023';
  END IF;

  IF NOT public.has_business_role(p_business_id, ARRAY['owner']) THEN
    RAISE EXCEPTION 'Owner privileges required to update business profile' USING ERRCODE = '42501';
  END IF;

  IF p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object' THEN
    RAISE EXCEPTION 'payload must be a JSON object' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_existing
  FROM public.businesses
  WHERE id = p_business_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Business not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_settings
  FROM public.business_settings
  WHERE business_id = p_business_id
  FOR SHARE;

  IF p_payload ? 'name' THEN
    v_new_name := NULLIF(btrim(COALESCE(p_payload->>'name', '')), '');
    IF v_new_name IS NULL THEN
      RAISE EXCEPTION 'Business name cannot be empty' USING ERRCODE = '22023';
    END IF;
  ELSE
    v_new_name := v_existing.name;
  END IF;

  IF p_payload ? 'legal_name' THEN
    v_new_legal_name := NULLIF(btrim(COALESCE(p_payload->>'legal_name', '')), '');
    IF v_new_legal_name IS NULL THEN
      RAISE EXCEPTION 'Legal name cannot be empty' USING ERRCODE = '22023';
    END IF;
  ELSE
    v_new_legal_name := v_existing.legal_name;
  END IF;

  IF p_payload ? 'country' THEN
    v_new_country := COALESCE(NULLIF(btrim(COALESCE(p_payload->>'country', '')), ''), 'India');
  ELSE
    v_new_country := v_existing.country;
  END IF;

  IF p_payload ? 'tax_id' THEN
    v_new_tax_id := NULLIF(btrim(COALESCE(p_payload->>'tax_id', '')), '');
  ELSE
    v_new_tax_id := v_existing.tax_id;
  END IF;

  IF COALESCE(v_settings.tax_enabled, false) AND v_new_tax_id IS NULL THEN
    RAISE EXCEPTION 'Cannot clear tax_id while tax invoicing is enabled in business settings'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.businesses
  SET
    name                = v_new_name,
    legal_name          = v_new_legal_name,
    tagline             = CASE WHEN p_payload ? 'tagline' THEN NULLIF(btrim(COALESCE(p_payload->>'tagline', '')), '') ELSE v_existing.tagline END,
    address_line1       = CASE WHEN p_payload ? 'address_line1' THEN NULLIF(btrim(COALESCE(p_payload->>'address_line1', '')), '') ELSE v_existing.address_line1 END,
    address_line2       = CASE WHEN p_payload ? 'address_line2' THEN NULLIF(btrim(COALESCE(p_payload->>'address_line2', '')), '') ELSE v_existing.address_line2 END,
    city                = CASE WHEN p_payload ? 'city' THEN NULLIF(btrim(COALESCE(p_payload->>'city', '')), '') ELSE v_existing.city END,
    state               = CASE WHEN p_payload ? 'state' THEN NULLIF(btrim(COALESCE(p_payload->>'state', '')), '') ELSE v_existing.state END,
    postal_code         = CASE WHEN p_payload ? 'postal_code' THEN NULLIF(btrim(COALESCE(p_payload->>'postal_code', '')), '') ELSE v_existing.postal_code END,
    country             = v_new_country,
    phone               = CASE WHEN p_payload ? 'phone' THEN NULLIF(btrim(COALESCE(p_payload->>'phone', '')), '') ELSE v_existing.phone END,
    email               = CASE WHEN p_payload ? 'email' THEN NULLIF(btrim(COALESCE(p_payload->>'email', '')), '') ELSE v_existing.email END,
    website             = CASE WHEN p_payload ? 'website' THEN NULLIF(btrim(COALESCE(p_payload->>'website', '')), '') ELSE v_existing.website END,
    tax_id              = v_new_tax_id,
    pan                 = CASE WHEN p_payload ? 'pan' THEN NULLIF(btrim(COALESCE(p_payload->>'pan', '')), '') ELSE v_existing.pan END,
    state_code          = CASE WHEN p_payload ? 'state_code' THEN NULLIF(btrim(COALESCE(p_payload->>'state_code', '')), '') ELSE v_existing.state_code END,
    bank_name           = CASE WHEN p_payload ? 'bank_name' THEN NULLIF(btrim(COALESCE(p_payload->>'bank_name', '')), '') ELSE v_existing.bank_name END,
    bank_account_name   = CASE WHEN p_payload ? 'bank_account_name' THEN NULLIF(btrim(COALESCE(p_payload->>'bank_account_name', '')), '') ELSE v_existing.bank_account_name END,
    bank_account_number = CASE WHEN p_payload ? 'bank_account_number' THEN NULLIF(btrim(COALESCE(p_payload->>'bank_account_number', '')), '') ELSE v_existing.bank_account_number END,
    bank_routing_code   = CASE WHEN p_payload ? 'bank_routing_code' THEN NULLIF(btrim(COALESCE(p_payload->>'bank_routing_code', '')), '') ELSE v_existing.bank_routing_code END,
    upi_id              = CASE WHEN p_payload ? 'upi_id' THEN NULLIF(btrim(COALESCE(p_payload->>'upi_id', '')), '') ELSE v_existing.upi_id END
  WHERE id = p_business_id
  RETURNING * INTO v_updated;

  RETURN v_updated;
END;
$$;

REVOKE ALL ON FUNCTION public.update_business(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_business(uuid, jsonb) TO authenticated, service_role, postgres;

-- Owner-only workspace operational & tax settings update
CREATE OR REPLACE FUNCTION public.update_business_settings(
  p_business_id uuid,
  p_payload     jsonb
)
  RETURNS public.business_settings
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  v_user_id          uuid;
  v_biz              public.businesses;
  v_existing         public.business_settings;
  v_updated          public.business_settings;
  v_sku_prefix       text;
  v_invoice_prefix   text;
  v_fy_type          text;
  v_currency_code    text;
  v_currency_locale  text;
  v_is_tax_reg       boolean;
  v_tax_enabled      boolean;
  v_tax_confirmed    boolean;
  v_tax_label        text;
  v_default_tax_rate numeric(5,2);
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_business_id IS NULL THEN
    RAISE EXCEPTION 'business_id is required' USING ERRCODE = '22023';
  END IF;

  IF NOT public.has_business_role(p_business_id, ARRAY['owner']) THEN
    RAISE EXCEPTION 'Owner privileges required to update business settings' USING ERRCODE = '42501';
  END IF;

  IF p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object' THEN
    RAISE EXCEPTION 'payload must be a JSON object' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_biz
  FROM public.businesses
  WHERE id = p_business_id
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Business not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_existing
  FROM public.business_settings
  WHERE business_id = p_business_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Business settings not found' USING ERRCODE = 'P0002';
  END IF;

  v_sku_prefix := CASE WHEN p_payload ? 'sku_prefix'
    THEN NULLIF(btrim(COALESCE(p_payload->>'sku_prefix', '')), '')
    ELSE v_existing.sku_prefix
  END;
  IF v_sku_prefix IS NULL OR v_sku_prefix ~ '\s' OR length(v_sku_prefix) > 12 THEN
    RAISE EXCEPTION 'sku_prefix must be non-empty, <= 12 characters, and contain no whitespace'
      USING ERRCODE = '22023';
  END IF;

  v_invoice_prefix := CASE WHEN p_payload ? 'invoice_prefix'
    THEN NULLIF(btrim(COALESCE(p_payload->>'invoice_prefix', '')), '')
    ELSE v_existing.invoice_prefix
  END;
  IF v_invoice_prefix IS NULL OR v_invoice_prefix ~ '[\s/]' OR length(v_invoice_prefix) > 12 THEN
    RAISE EXCEPTION 'invoice_prefix must be non-empty, <= 12 characters, and contain no whitespace or "/"'
      USING ERRCODE = '22023';
  END IF;

  v_fy_type := CASE WHEN p_payload ? 'financial_year_type'
    THEN NULLIF(btrim(COALESCE(p_payload->>'financial_year_type', '')), '')
    ELSE v_existing.financial_year_type
  END;
  IF v_fy_type IS NULL OR v_fy_type NOT IN ('apr_mar', 'jan_dec') THEN
    RAISE EXCEPTION 'financial_year_type must be apr_mar or jan_dec' USING ERRCODE = '22023';
  END IF;

  v_currency_code := CASE WHEN p_payload ? 'currency_code'
    THEN upper(NULLIF(btrim(COALESCE(p_payload->>'currency_code', '')), ''))
    ELSE v_existing.currency_code
  END;
  IF v_currency_code IS NULL OR v_currency_code !~ '^[A-Z]{3}$' THEN
    RAISE EXCEPTION 'currency_code must be a 3-letter ISO code' USING ERRCODE = '22023';
  END IF;

  v_currency_locale := CASE WHEN p_payload ? 'currency_locale'
    THEN NULLIF(btrim(COALESCE(p_payload->>'currency_locale', '')), '')
    ELSE v_existing.currency_locale
  END;
  IF v_currency_locale IS NULL THEN
    RAISE EXCEPTION 'currency_locale cannot be empty' USING ERRCODE = '22023';
  END IF;

  v_is_tax_reg := CASE WHEN p_payload ? 'is_tax_registered'
    THEN COALESCE((p_payload->>'is_tax_registered')::boolean, false)
    ELSE v_existing.is_tax_registered
  END;

  v_tax_enabled := CASE WHEN p_payload ? 'tax_enabled'
    THEN COALESCE((p_payload->>'tax_enabled')::boolean, false)
    ELSE v_existing.tax_enabled
  END;

  v_tax_confirmed := CASE WHEN p_payload ? 'tax_confirmed_with_accountant'
    THEN COALESCE((p_payload->>'tax_confirmed_with_accountant')::boolean, false)
    ELSE v_existing.tax_confirmed_with_accountant
  END;

  v_tax_label := CASE WHEN p_payload ? 'tax_label'
    THEN NULLIF(btrim(COALESCE(p_payload->>'tax_label', '')), '')
    ELSE v_existing.tax_label
  END;
  IF v_tax_label IS NULL THEN
    RAISE EXCEPTION 'tax_label cannot be empty' USING ERRCODE = '22023';
  END IF;

  v_default_tax_rate := CASE WHEN p_payload ? 'default_tax_rate'
    THEN ROUND(COALESCE(NULLIF(btrim(COALESCE(p_payload->>'default_tax_rate', '')), '')::numeric, 0), 2)
    ELSE v_existing.default_tax_rate
  END;
  IF v_default_tax_rate < 0 OR v_default_tax_rate > 100 THEN
    RAISE EXCEPTION 'default_tax_rate must be between 0 and 100' USING ERRCODE = '22023';
  END IF;

  -- Enforce multi-gate tax safeguards
  IF v_tax_enabled THEN
    IF NOT v_is_tax_reg THEN
      RAISE EXCEPTION 'Business must be marked tax-registered before enabling tax invoicing'
        USING ERRCODE = '22023';
    END IF;
    IF NOT v_tax_confirmed THEN
      RAISE EXCEPTION 'Accountant confirmation is required before enabling tax invoicing'
        USING ERRCODE = '22023';
    END IF;
    IF NULLIF(btrim(COALESCE(v_biz.tax_id, '')), '') IS NULL THEN
      RAISE EXCEPTION 'A business Tax ID / GSTIN must be saved in Business Profile before enabling tax invoicing'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  UPDATE public.business_settings
  SET
    sku_prefix                    = v_sku_prefix,
    invoice_prefix                = v_invoice_prefix,
    financial_year_type           = v_fy_type,
    currency_code                 = v_currency_code,
    currency_locale               = v_currency_locale,
    is_tax_registered             = v_is_tax_reg,
    tax_enabled                   = v_tax_enabled,
    tax_confirmed_with_accountant = v_tax_confirmed,
    tax_label                     = v_tax_label,
    default_tax_rate              = v_default_tax_rate,
    default_terms                 = CASE WHEN p_payload ? 'default_terms' THEN NULLIF(btrim(COALESCE(p_payload->>'default_terms', '')), '') ELSE v_existing.default_terms END,
    default_footer                = CASE WHEN p_payload ? 'default_footer' THEN NULLIF(btrim(COALESCE(p_payload->>'default_footer', '')), '') ELSE v_existing.default_footer END
  WHERE business_id = p_business_id
  RETURNING * INTO v_updated;

  RETURN v_updated;
END;
$$;

REVOKE ALL ON FUNCTION public.update_business_settings(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_business_settings(uuid, jsonb) TO authenticated, service_role, postgres;

-- Owner/Admin team directory listing
CREATE OR REPLACE FUNCTION public.list_business_members(
  p_business_id uuid
)
  RETURNS TABLE (
    membership_id uuid,
    user_id       uuid,
    email         text,
    full_name     text,
    role          text,
    status        text,
    created_at    timestamptz
  )
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_business_id IS NULL THEN
    RAISE EXCEPTION 'business_id is required' USING ERRCODE = '22023';
  END IF;

  IF NOT public.has_business_role(p_business_id, ARRAY['owner', 'admin']) THEN
    RAISE EXCEPTION 'Owner or admin privileges required to list team members' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    bm.id AS membership_id,
    bm.user_id,
    up.email,
    up.full_name,
    bm.role,
    bm.status,
    bm.created_at
  FROM public.business_memberships bm
  JOIN public.user_profiles up ON up.id = bm.user_id
  WHERE bm.business_id = p_business_id
  ORDER BY
    CASE bm.role WHEN 'owner' THEN 1 WHEN 'admin' THEN 2 ELSE 3 END,
    bm.created_at ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.list_business_members(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_business_members(uuid) TO authenticated, service_role, postgres;

-- Owner-only membership management with last-owner invariant
CREATE OR REPLACE FUNCTION public.manage_business_membership(
  p_business_id    uuid,
  p_action         text,
  p_target_user_id uuid DEFAULT NULL,
  p_target_email   text DEFAULT NULL,
  p_role           text DEFAULT 'staff'
)
  RETURNS public.business_memberships
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  v_caller_id   uuid;
  v_biz         public.businesses;
  v_target_uid  uuid;
  v_clean_email text;
  v_clean_role  text;
  v_member      public.business_memberships;
  v_result      public.business_memberships;
  v_other_owners integer;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_business_id IS NULL THEN
    RAISE EXCEPTION 'business_id is required' USING ERRCODE = '22023';
  END IF;

  IF NOT public.has_business_role(p_business_id, ARRAY['owner']) THEN
    RAISE EXCEPTION 'Owner privileges required to manage memberships' USING ERRCODE = '42501';
  END IF;

  IF p_action IS NULL OR p_action NOT IN ('add_by_email', 'update_role', 'suspend', 'reactivate', 'remove') THEN
    RAISE EXCEPTION 'Invalid membership action: %', p_action USING ERRCODE = '22023';
  END IF;

  -- Lock parent business row to serialize membership mutations & protect last-owner invariant
  SELECT * INTO v_biz
  FROM public.businesses
  WHERE id = p_business_id
  FOR UPDATE;

  IF NOT FOUND OR NOT v_biz.is_active THEN
    RAISE EXCEPTION 'Active business not found' USING ERRCODE = 'P0002';
  END IF;

  v_clean_role := COALESCE(NULLIF(btrim(COALESCE(p_role, '')), ''), 'staff');

  IF p_action = 'add_by_email' THEN
    IF v_clean_role NOT IN ('owner', 'admin', 'staff') THEN
      RAISE EXCEPTION 'Invalid role: %. Must be owner, admin, or staff', v_clean_role
        USING ERRCODE = '22023';
    END IF;

    v_clean_email := NULLIF(lower(btrim(COALESCE(p_target_email, ''))), '');
    IF v_clean_email IS NULL THEN
      RAISE EXCEPTION 'target_email is required for add_by_email' USING ERRCODE = '22023';
    END IF;

    SELECT id INTO v_target_uid
    FROM public.user_profiles
    WHERE lower(btrim(email)) = v_clean_email
    LIMIT 1;

    IF v_target_uid IS NULL THEN
      SELECT id INTO v_target_uid
      FROM auth.users
      WHERE lower(btrim(COALESCE(email, ''))) = v_clean_email
      LIMIT 1;

      IF v_target_uid IS NOT NULL THEN
        INSERT INTO public.user_profiles (id, email, full_name)
        SELECT
          u.id,
          COALESCE(NULLIF(btrim(COALESCE(u.email, '')), ''), v_clean_email),
          COALESCE(NULLIF(btrim(COALESCE(u.raw_user_meta_data->>'full_name', '')), ''), '')
        FROM auth.users u
        WHERE u.id = v_target_uid
        ON CONFLICT (id) DO NOTHING;
      END IF;
    END IF;

    IF v_target_uid IS NULL THEN
      RAISE EXCEPTION 'No registered user found with email %. Ask the user to sign up first.', v_clean_email
        USING ERRCODE = 'P0002';
    END IF;

    SELECT * INTO v_member
    FROM public.business_memberships
    WHERE business_id = p_business_id
      AND user_id = v_target_uid
    FOR UPDATE;

    IF FOUND THEN
      IF v_member.status = 'active' THEN
        RAISE EXCEPTION 'User is already an active member of this workspace'
          USING ERRCODE = '23505';
      END IF;

      UPDATE public.business_memberships
      SET
        role       = v_clean_role,
        status     = 'active',
        invited_by = v_caller_id
      WHERE id = v_member.id
      RETURNING * INTO v_result;
    ELSE
      INSERT INTO public.business_memberships (
        business_id, user_id, role, status, invited_by
      )
      VALUES (
        p_business_id, v_target_uid, v_clean_role, 'active', v_caller_id
      )
      RETURNING * INTO v_result;
    END IF;

    RETURN v_result;
  END IF;

  -- Remaining actions require p_target_user_id
  IF p_target_user_id IS NULL THEN
    RAISE EXCEPTION 'target_user_id is required for action %', p_action USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_member
  FROM public.business_memberships
  WHERE business_id = p_business_id
    AND user_id = p_target_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Membership not found for user in this workspace' USING ERRCODE = 'P0002';
  END IF;

  IF p_action = 'update_role' THEN
    IF v_clean_role NOT IN ('owner', 'admin', 'staff') THEN
      RAISE EXCEPTION 'Invalid role: %. Must be owner, admin, or staff', v_clean_role
        USING ERRCODE = '22023';
    END IF;

    IF v_member.role = 'owner' AND v_member.status = 'active' AND v_clean_role <> 'owner' THEN
      SELECT count(*) INTO v_other_owners
      FROM public.business_memberships
      WHERE business_id = p_business_id
        AND role = 'owner'
        AND status = 'active'
        AND id <> v_member.id;

      IF v_other_owners = 0 THEN
        RAISE EXCEPTION 'Cannot demote the last active owner of this workspace'
          USING ERRCODE = '22023';
      END IF;
    END IF;

    UPDATE public.business_memberships
    SET role = v_clean_role
    WHERE id = v_member.id
    RETURNING * INTO v_result;

    RETURN v_result;
  END IF;

  IF p_action = 'suspend' THEN
    IF v_member.role = 'owner' AND v_member.status = 'active' THEN
      SELECT count(*) INTO v_other_owners
      FROM public.business_memberships
      WHERE business_id = p_business_id
        AND role = 'owner'
        AND status = 'active'
        AND id <> v_member.id;

      IF v_other_owners = 0 THEN
        RAISE EXCEPTION 'Cannot suspend the last active owner of this workspace'
          USING ERRCODE = '22023';
      END IF;
    END IF;

    UPDATE public.business_memberships
    SET status = 'suspended'
    WHERE id = v_member.id
    RETURNING * INTO v_result;

    PERFORM set_config('app.profile_rpc_active', 'true', true);
    UPDATE public.user_profiles
    SET default_business_id = NULL
    WHERE id = p_target_user_id
      AND default_business_id = p_business_id;
    PERFORM set_config('app.profile_rpc_active', 'false', true);

    RETURN v_result;
  END IF;

  IF p_action = 'reactivate' THEN
    UPDATE public.business_memberships
    SET status = 'active'
    WHERE id = v_member.id
    RETURNING * INTO v_result;

    RETURN v_result;
  END IF;

  -- p_action = 'remove'
  IF v_member.role = 'owner' AND v_member.status = 'active' THEN
    SELECT count(*) INTO v_other_owners
    FROM public.business_memberships
    WHERE business_id = p_business_id
      AND role = 'owner'
      AND status = 'active'
      AND id <> v_member.id;

    IF v_other_owners = 0 THEN
      RAISE EXCEPTION 'Cannot remove the last active owner of this workspace'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  DELETE FROM public.business_memberships
  WHERE id = v_member.id
  RETURNING * INTO v_result;

  PERFORM set_config('app.profile_rpc_active', 'true', true);
  UPDATE public.user_profiles
  SET default_business_id = NULL
  WHERE id = p_target_user_id
    AND default_business_id = p_business_id;
  PERFORM set_config('app.profile_rpc_active', 'false', true);

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.manage_business_membership(uuid, text, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.manage_business_membership(uuid, text, uuid, text, text) TO authenticated, service_role, postgres;
