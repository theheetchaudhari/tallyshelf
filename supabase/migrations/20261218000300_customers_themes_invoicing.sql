-- =============================================================================
-- Migration 000300: Customers, Invoice Themes & Standalone Invoicing
-- Target Engine: PostgreSQL 17 on Hosted Supabase
-- Tables:
--   1. public.customers
--   2. public.invoice_themes
--   3. public.invoice_sequences
--   4. public.invoices
--   5. public.invoice_items        (numeric(12,3) quantity)
--   6. public.invoice_payments     (append-only payment ledger)
--   7. public.invoice_audit_logs   (append-only audit trail w/ draft-delete exception)
-- Triggers & RPCs:
--   - public.protect_customer_immutable_fields()
--   - public.protect_invoice_theme_invariants()
--   - public.enforce_invoice_immutability()
--   - public.enforce_invoice_items_immutability()
--   - public.prevent_invoice_ledger_mutation()
--   - public.get_financial_year(date, text)
--   - public.create_business_workspace(...) (updated to seed Classic Corporate theme)
--   - public.save_invoice_draft(uuid, jsonb, uuid)
--   - public.delete_invoice_draft(uuid, uuid)
--   - public.issue_invoice(uuid, uuid, uuid)
--   - public.record_invoice_payment(uuid, uuid, numeric, date, text, text, text, uuid)
--   - public.cancel_invoice(uuid, uuid, text, boolean, uuid)
--   - public.set_default_invoice_theme(uuid, uuid)
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. public.customers (Business-scoped billing contact directory)
-- ---------------------------------------------------------------------------

CREATE TABLE public.customers (
  id              uuid        NOT NULL DEFAULT gen_random_uuid(),
  business_id     uuid        NOT NULL,
  name            text        NOT NULL,
  company_name    text,
  phone           text,
  email           text,
  billing_address text,
  tax_id          text,
  notes           text,
  is_active       boolean     NOT NULL DEFAULT true,
  created_by      uuid        NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT customers_pkey PRIMARY KEY (id),
  CONSTRAINT customers_biz_id_key UNIQUE (business_id, id),
  CONSTRAINT customers_business_fkey
    FOREIGN KEY (business_id) REFERENCES public.businesses(id) ON DELETE CASCADE,
  CONSTRAINT customers_created_by_fkey
    FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE RESTRICT,
  CONSTRAINT customers_name_not_blank_check
    CHECK (btrim(name) <> '')
);

ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;

CREATE UNIQUE INDEX idx_customers_biz_dedupe
  ON public.customers (
    business_id,
    lower(btrim(name)),
    COALESCE(NULLIF(regexp_replace(COALESCE(phone, ''), '\D', '', 'g'), ''), '')
  );

CREATE INDEX idx_customers_biz_active
  ON public.customers (business_id, created_at DESC)
  WHERE is_active = true;

CREATE INDEX idx_customers_created_by
  ON public.customers (created_by);

CREATE OR REPLACE FUNCTION public.protect_customer_immutable_fields()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.business_id IS DISTINCT FROM OLD.business_id
     OR NEW.created_by IS DISTINCT FROM OLD.created_by
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'customers identity columns cannot be modified' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_customer_immutable_fields() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.protect_customer_immutable_fields() TO postgres, service_role;

DROP TRIGGER IF EXISTS trg_customers_10_protect ON public.customers;
CREATE TRIGGER trg_customers_10_protect
  BEFORE UPDATE ON public.customers
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_customer_immutable_fields();

DROP TRIGGER IF EXISTS trg_customers_updated_at ON public.customers;
CREATE TRIGGER trg_customers_updated_at
  BEFORE UPDATE ON public.customers
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE POLICY "Members can view customers"
  ON public.customers
  FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

CREATE POLICY "Staff and above can create customers"
  ON public.customers
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_business_role(business_id, ARRAY['owner', 'admin', 'staff'])
    AND created_by = (SELECT auth.uid())
  );

CREATE POLICY "Staff and above can update customers"
  ON public.customers
  FOR UPDATE
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner', 'admin', 'staff']))
  WITH CHECK (public.has_business_role(business_id, ARRAY['owner', 'admin', 'staff']));

CREATE POLICY "Staff and above can delete customers"
  ON public.customers
  FOR DELETE
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner', 'admin', 'staff']));

REVOKE ALL ON TABLE public.customers FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.customers TO postgres, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.customers TO authenticated;

-- ---------------------------------------------------------------------------
-- 2. public.invoice_themes (Design Studio templates per business)
-- ---------------------------------------------------------------------------

CREATE TABLE public.invoice_themes (
  id                   uuid         NOT NULL DEFAULT gen_random_uuid(),
  business_id          uuid         NOT NULL,
  name                 text         NOT NULL,
  template_key         text         NOT NULL DEFAULT 'classic_corporate',
  is_default           boolean      NOT NULL DEFAULT false,
  primary_color        text         NOT NULL DEFAULT '#002848',
  accent_color         text         NOT NULL DEFAULT '#009898',
  text_color           text         NOT NULL DEFAULT '#0F172A',
  muted_color          text         NOT NULL DEFAULT '#64748B',
  surface_color        text         NOT NULL DEFAULT '#F8FAFC',
  font_family          text         NOT NULL DEFAULT 'manrope',
  logo_url             text,
  logo_position        text         NOT NULL DEFAULT 'left',
  signature_url        text,
  signature_position   text         NOT NULL DEFAULT 'right',
  signature_label      text         NOT NULL DEFAULT 'Authorised Signatory',
  background_image_url text,
  background_opacity   numeric(3,2) NOT NULL DEFAULT 0.08,
  watermark_logo_url   text,
  watermark_opacity    numeric(3,2) NOT NULL DEFAULT 0.06,
  watermark_size       integer      NOT NULL DEFAULT 260,
  watermark_position   text         NOT NULL DEFAULT 'center',
  header_text          text,
  footer_text          text,
  terms_and_conditions text,
  show_bank_details    boolean      NOT NULL DEFAULT true,
  show_upi_details     boolean      NOT NULL DEFAULT true,
  show_sku_column      boolean      NOT NULL DEFAULT true,
  created_at           timestamptz  NOT NULL DEFAULT now(),
  updated_at           timestamptz  NOT NULL DEFAULT now(),

  CONSTRAINT invoice_themes_pkey PRIMARY KEY (id),
  CONSTRAINT invoice_themes_biz_id_key UNIQUE (business_id, id),
  CONSTRAINT invoice_themes_business_fkey
    FOREIGN KEY (business_id) REFERENCES public.businesses(id) ON DELETE CASCADE,
  CONSTRAINT invoice_themes_name_not_blank_check
    CHECK (btrim(name) <> ''),
  CONSTRAINT invoice_themes_template_key_check
    CHECK (template_key IN ('classic_corporate', 'modern_minimal', 'bold_ledger', 'custom')),
  CONSTRAINT invoice_themes_font_family_check
    CHECK (font_family IN ('manrope', 'space_grotesk', 'classic_serif', 'system_sans')),
  CONSTRAINT invoice_themes_logo_position_check
    CHECK (logo_position IN ('left', 'center', 'right')),
  CONSTRAINT invoice_themes_signature_position_check
    CHECK (signature_position IN ('left', 'center', 'right')),
  CONSTRAINT invoice_themes_watermark_position_check
    CHECK (watermark_position IN ('center', 'diagonal', 'top_right', 'bottom_right', 'top_left', 'bottom_left')),
  CONSTRAINT invoice_themes_opacity_check
    CHECK (background_opacity >= 0 AND background_opacity <= 1 AND watermark_opacity >= 0 AND watermark_opacity <= 1),
  CONSTRAINT invoice_themes_watermark_size_check
    CHECK (watermark_size BETWEEN 60 AND 600)
);

ALTER TABLE public.invoice_themes ENABLE ROW LEVEL SECURITY;

CREATE UNIQUE INDEX idx_invoice_themes_one_default_per_biz
  ON public.invoice_themes (business_id)
  WHERE is_default = true;

CREATE INDEX idx_invoice_themes_biz_created
  ON public.invoice_themes (business_id, created_at ASC);

CREATE OR REPLACE FUNCTION public.protect_invoice_theme_invariants()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.is_default = true
       AND current_setting('app.theme_default_rpc_active', true) IS DISTINCT FROM 'true' THEN
      RAISE EXCEPTION 'Default theme must be assigned via set_default_invoice_theme()'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.business_id IS DISTINCT FROM OLD.business_id
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'invoice_themes identity columns cannot be modified'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.is_default IS DISTINCT FROM OLD.is_default
       AND current_setting('app.theme_default_rpc_active', true) IS DISTINCT FROM 'true' THEN
      RAISE EXCEPTION 'Default theme must be changed via set_default_invoice_theme()'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- TG_OP = 'DELETE'
  IF OLD.is_default = true THEN
    IF EXISTS (SELECT 1 FROM public.businesses WHERE id = OLD.business_id) THEN
      RAISE EXCEPTION 'Cannot delete the default invoice theme; set another theme as default first'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN OLD;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_invoice_theme_invariants() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.protect_invoice_theme_invariants() TO postgres, service_role;

DROP TRIGGER IF EXISTS trg_invoice_themes_10_protect ON public.invoice_themes;
CREATE TRIGGER trg_invoice_themes_10_protect
  BEFORE INSERT OR UPDATE OR DELETE ON public.invoice_themes
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_invoice_theme_invariants();

DROP TRIGGER IF EXISTS trg_invoice_themes_updated_at ON public.invoice_themes;
CREATE TRIGGER trg_invoice_themes_updated_at
  BEFORE UPDATE ON public.invoice_themes
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE POLICY "Members can view invoice themes"
  ON public.invoice_themes
  FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

CREATE POLICY "Owners and admins can create invoice themes"
  ON public.invoice_themes
  FOR INSERT
  TO authenticated
  WITH CHECK (public.has_business_role(business_id, ARRAY['owner', 'admin']));

CREATE POLICY "Owners and admins can update invoice themes"
  ON public.invoice_themes
  FOR UPDATE
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner', 'admin']))
  WITH CHECK (public.has_business_role(business_id, ARRAY['owner', 'admin']));

CREATE POLICY "Owners and admins can delete invoice themes"
  ON public.invoice_themes
  FOR DELETE
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner', 'admin']));

REVOKE ALL ON TABLE public.invoice_themes FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.invoice_themes TO postgres, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.invoice_themes TO authenticated;

-- ---------------------------------------------------------------------------
-- 3. public.invoice_sequences (Internal per-business, per-FY counter)
-- ---------------------------------------------------------------------------

CREATE TABLE public.invoice_sequences (
  id             uuid        NOT NULL DEFAULT gen_random_uuid(),
  business_id    uuid        NOT NULL,
  financial_year text        NOT NULL,
  last_number    integer     NOT NULL DEFAULT 0,
  updated_at     timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT invoice_sequences_pkey PRIMARY KEY (id),
  CONSTRAINT invoice_sequences_biz_fy_key UNIQUE (business_id, financial_year),
  CONSTRAINT invoice_sequences_business_fkey
    FOREIGN KEY (business_id) REFERENCES public.businesses(id) ON DELETE RESTRICT,
  CONSTRAINT invoice_sequences_last_number_check CHECK (last_number >= 0),
  CONSTRAINT invoice_sequences_fy_format_check
    CHECK (financial_year ~ '^([0-9]{2}-[0-9]{2}|[0-9]{4})$')
);

ALTER TABLE public.invoice_sequences ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_invoice_sequences_updated_at ON public.invoice_sequences;
CREATE TRIGGER trg_invoice_sequences_updated_at
  BEFORE UPDATE ON public.invoice_sequences
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

REVOKE ALL ON TABLE public.invoice_sequences FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.invoice_sequences TO postgres, service_role;

-- Financial year helper supporting both apr_mar ('26-27') and jan_dec ('2026')
CREATE OR REPLACE FUNCTION public.get_financial_year(
  p_date    date,
  p_fy_type text DEFAULT 'apr_mar'
)
  RETURNS text
  LANGUAGE plpgsql
  IMMUTABLE
  SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  v_year       integer;
  v_start_year integer;
BEGIN
  IF p_date IS NULL THEN
    RAISE EXCEPTION 'p_date is required' USING ERRCODE = '22023';
  END IF;

  v_year := EXTRACT(YEAR FROM p_date)::integer;

  IF p_fy_type = 'jan_dec' THEN
    RETURN lpad(v_year::text, 4, '0');
  ELSIF p_fy_type = 'apr_mar' THEN
    IF EXTRACT(MONTH FROM p_date)::integer >= 4 THEN
      v_start_year := v_year;
    ELSE
      v_start_year := v_year - 1;
    END IF;
    RETURN lpad((v_start_year % 100)::text, 2, '0') || '-' || lpad(((v_start_year + 1) % 100)::text, 2, '0');
  ELSE
    RAISE EXCEPTION 'Invalid financial_year_type: %', p_fy_type USING ERRCODE = '22023';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.get_financial_year(date, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_financial_year(date, text) TO authenticated, service_role, postgres;

-- ---------------------------------------------------------------------------
-- 4. public.invoices, invoice_items, invoice_payments, invoice_audit_logs
-- ---------------------------------------------------------------------------

CREATE TABLE public.invoices (
  id                      uuid          NOT NULL DEFAULT gen_random_uuid(),
  business_id             uuid          NOT NULL,
  theme_id                uuid,
  customer_id             uuid,
  invoice_number          text,
  financial_year          text,
  invoice_date            date          NOT NULL DEFAULT CURRENT_DATE,
  due_date                date,
  status                  text          NOT NULL DEFAULT 'draft',
  payment_status          text          NOT NULL DEFAULT 'unpaid',
  is_walk_in              boolean       NOT NULL DEFAULT false,
  customer_name           text          NOT NULL,
  customer_company        text,
  customer_phone          text,
  customer_email          text,
  customer_address        text,
  customer_tax_id         text,
  gross_amount            numeric(12,2) NOT NULL DEFAULT 0,
  item_discount_total     numeric(12,2) NOT NULL DEFAULT 0,
  subtotal                numeric(12,2) NOT NULL DEFAULT 0,
  overall_discount_type   text          NOT NULL DEFAULT 'none',
  overall_discount_value  numeric(12,2) NOT NULL DEFAULT 0,
  overall_discount_amount numeric(12,2) NOT NULL DEFAULT 0,
  tax_rate                numeric(5,2)  NOT NULL DEFAULT 0,
  tax_amount              numeric(12,2) NOT NULL DEFAULT 0,
  total_amount            numeric(12,2) NOT NULL DEFAULT 0,
  amount_received         numeric(12,2) NOT NULL DEFAULT 0,
  outstanding_amount      numeric(12,2) NOT NULL DEFAULT 0,
  notes                   text,
  terms_and_conditions    text,
  footer_text             text,
  business_snapshot       jsonb,
  theme_snapshot          jsonb,
  stock_deducted          boolean       NOT NULL DEFAULT false,
  stock_restored          boolean       NOT NULL DEFAULT false,
  issue_request_id        uuid,
  cancel_request_id       uuid,
  issued_at               timestamptz,
  issued_by               uuid,
  cancelled_at            timestamptz,
  cancelled_by            uuid,
  cancellation_reason     text,
  created_by              uuid          NOT NULL,
  created_at              timestamptz   NOT NULL DEFAULT now(),
  updated_at              timestamptz   NOT NULL DEFAULT now(),

  CONSTRAINT invoices_pkey PRIMARY KEY (id),
  CONSTRAINT invoices_biz_id_key UNIQUE (business_id, id),
  CONSTRAINT invoices_business_fkey
    FOREIGN KEY (business_id) REFERENCES public.businesses(id) ON DELETE RESTRICT,
  CONSTRAINT invoices_biz_theme_fkey
    FOREIGN KEY (business_id, theme_id) REFERENCES public.invoice_themes(business_id, id) ON DELETE SET NULL (theme_id),
  CONSTRAINT invoices_biz_customer_fkey
    FOREIGN KEY (business_id, customer_id) REFERENCES public.customers(business_id, id) ON DELETE SET NULL (customer_id),
  CONSTRAINT invoices_issued_by_fkey
    FOREIGN KEY (issued_by) REFERENCES auth.users(id) ON DELETE RESTRICT,
  CONSTRAINT invoices_cancelled_by_fkey
    FOREIGN KEY (cancelled_by) REFERENCES auth.users(id) ON DELETE RESTRICT,
  CONSTRAINT invoices_created_by_fkey
    FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE RESTRICT,
  CONSTRAINT invoices_status_check
    CHECK (status IN ('draft', 'issued', 'cancelled')),
  CONSTRAINT invoices_payment_status_check
    CHECK (payment_status IN ('unpaid', 'partial', 'paid')),
  CONSTRAINT invoices_customer_name_not_blank_check
    CHECK (btrim(customer_name) <> ''),
  CONSTRAINT invoices_invoice_date_check
    CHECK (invoice_date >= DATE '2000-01-01'),
  CONSTRAINT invoices_fy_format_check
    CHECK (financial_year IS NULL OR financial_year ~ '^([0-9]{2}-[0-9]{2}|[0-9]{4})$'),
  CONSTRAINT invoices_issued_snapshot_check
    CHECK (status = 'draft' OR (invoice_number IS NOT NULL AND financial_year IS NOT NULL AND business_snapshot IS NOT NULL AND theme_snapshot IS NOT NULL)),
  CONSTRAINT invoices_cancelled_reason_check
    CHECK (status <> 'cancelled' OR (cancelled_at IS NOT NULL AND btrim(COALESCE(cancellation_reason, '')) <> '')),
  CONSTRAINT invoices_overall_discount_type_check
    CHECK (overall_discount_type IN ('none', 'fixed', 'percent')),
  CONSTRAINT invoices_overall_discount_percent_check
    CHECK (overall_discount_type <> 'percent' OR overall_discount_value <= 100),
  CONSTRAINT invoices_tax_rate_check
    CHECK (tax_rate >= 0 AND tax_rate <= 100),
  CONSTRAINT invoices_amounts_non_negative_check CHECK (
    gross_amount >= 0
    AND item_discount_total >= 0
    AND subtotal >= 0
    AND overall_discount_value >= 0
    AND overall_discount_amount >= 0
    AND tax_amount >= 0
    AND total_amount >= 0
    AND amount_received >= 0
    AND outstanding_amount >= 0
  ),
  CONSTRAINT invoices_payment_bounds_check
    CHECK (amount_received <= total_amount)
);

ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;

CREATE UNIQUE INDEX idx_invoices_biz_number
  ON public.invoices (business_id, invoice_number)
  WHERE invoice_number IS NOT NULL;

CREATE UNIQUE INDEX idx_invoices_biz_issue_req
  ON public.invoices (business_id, issue_request_id)
  WHERE issue_request_id IS NOT NULL;

CREATE UNIQUE INDEX idx_invoices_biz_cancel_req
  ON public.invoices (business_id, cancel_request_id)
  WHERE cancel_request_id IS NOT NULL;

CREATE INDEX idx_invoices_biz_status_date
  ON public.invoices (business_id, status, invoice_date DESC);

CREATE INDEX idx_invoices_biz_customer
  ON public.invoices (business_id, customer_id)
  WHERE customer_id IS NOT NULL;

CREATE INDEX idx_invoices_biz_theme
  ON public.invoices (business_id, theme_id)
  WHERE theme_id IS NOT NULL;

CREATE INDEX idx_invoices_created_by
  ON public.invoices (created_by);

CREATE INDEX idx_invoices_issued_by
  ON public.invoices (issued_by)
  WHERE issued_by IS NOT NULL;

CREATE INDEX idx_invoices_cancelled_by
  ON public.invoices (cancelled_by)
  WHERE cancelled_by IS NOT NULL;

CREATE POLICY "Members can view invoices"
  ON public.invoices
  FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

REVOKE ALL ON TABLE public.invoices FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.invoices TO postgres, service_role;
GRANT SELECT ON TABLE public.invoices TO authenticated;

-- Invoice line items (numeric(12,3) quantity)
CREATE TABLE public.invoice_items (
  id                    uuid          NOT NULL DEFAULT gen_random_uuid(),
  business_id           uuid          NOT NULL,
  invoice_id            uuid          NOT NULL,
  product_id            uuid          NOT NULL,
  sort_order            integer       NOT NULL DEFAULT 0,
  product_name_snapshot text          NOT NULL,
  sku_snapshot          text          NOT NULL,
  stock_unit_snapshot   text          NOT NULL,
  master_unit_price     numeric(12,2),
  unit_price            numeric(12,2) NOT NULL,
  quantity              numeric(12,3) NOT NULL,
  discount_type         text          NOT NULL DEFAULT 'none',
  discount_value        numeric(12,2) NOT NULL DEFAULT 0,
  discount_amount       numeric(12,2) NOT NULL DEFAULT 0,
  line_gross            numeric(12,2) NOT NULL DEFAULT 0,
  line_total            numeric(12,2) NOT NULL DEFAULT 0,
  issue_movement_id     uuid,
  restore_movement_id   uuid,
  created_at            timestamptz   NOT NULL DEFAULT now(),

  CONSTRAINT invoice_items_pkey PRIMARY KEY (id),
  CONSTRAINT invoice_items_biz_invoice_fkey
    FOREIGN KEY (business_id, invoice_id) REFERENCES public.invoices(business_id, id) ON DELETE CASCADE,
  CONSTRAINT invoice_items_biz_product_fkey
    FOREIGN KEY (business_id, product_id) REFERENCES public.products(business_id, id) ON DELETE RESTRICT,
  CONSTRAINT invoice_items_biz_issue_movement_fkey
    FOREIGN KEY (business_id, issue_movement_id) REFERENCES public.inventory_movements(business_id, id) ON DELETE RESTRICT,
  CONSTRAINT invoice_items_biz_restore_movement_fkey
    FOREIGN KEY (business_id, restore_movement_id) REFERENCES public.inventory_movements(business_id, id) ON DELETE RESTRICT,
  CONSTRAINT invoice_items_snapshots_not_blank_check
    CHECK (btrim(product_name_snapshot) <> '' AND btrim(sku_snapshot) <> '' AND btrim(stock_unit_snapshot) <> ''),
  CONSTRAINT invoice_items_pricing_check
    CHECK (quantity > 0 AND unit_price >= 0 AND (master_unit_price IS NULL OR master_unit_price >= 0)),
  CONSTRAINT invoice_items_discount_check
    CHECK (
      discount_type IN ('none', 'fixed', 'percent')
      AND (discount_type <> 'percent' OR discount_value <= 100)
      AND discount_value >= 0
      AND discount_amount >= 0
      AND line_gross >= 0
      AND line_total >= 0
    )
);

ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_invoice_items_invoice_sort
  ON public.invoice_items (invoice_id, sort_order ASC, id ASC);

CREATE INDEX idx_invoice_items_biz_product
  ON public.invoice_items (business_id, product_id);

CREATE INDEX idx_invoice_items_issue_movement
  ON public.invoice_items (issue_movement_id)
  WHERE issue_movement_id IS NOT NULL;

CREATE INDEX idx_invoice_items_restore_movement
  ON public.invoice_items (restore_movement_id)
  WHERE restore_movement_id IS NOT NULL;

CREATE POLICY "Members can view invoice items"
  ON public.invoice_items
  FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

REVOKE ALL ON TABLE public.invoice_items FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.invoice_items TO postgres, service_role;
GRANT SELECT ON TABLE public.invoice_items TO authenticated;

-- Invoice payments (append-only)
CREATE TABLE public.invoice_payments (
  id                uuid          NOT NULL DEFAULT gen_random_uuid(),
  business_id       uuid          NOT NULL,
  invoice_id        uuid          NOT NULL,
  amount            numeric(12,2) NOT NULL,
  payment_date      date          NOT NULL DEFAULT CURRENT_DATE,
  payment_method    text          NOT NULL,
  reference_number  text,
  notes             text,
  client_request_id uuid          NOT NULL,
  created_by        uuid          NOT NULL,
  created_at        timestamptz   NOT NULL DEFAULT now(),

  CONSTRAINT invoice_payments_pkey PRIMARY KEY (id),
  CONSTRAINT invoice_payments_biz_invoice_fkey
    FOREIGN KEY (business_id, invoice_id) REFERENCES public.invoices(business_id, id) ON DELETE RESTRICT,
  CONSTRAINT invoice_payments_created_by_fkey
    FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE RESTRICT,
  CONSTRAINT invoice_payments_biz_req_key UNIQUE (business_id, client_request_id),
  CONSTRAINT invoice_payments_amount_method_check
    CHECK (amount > 0 AND payment_method IN ('Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Other'))
);

ALTER TABLE public.invoice_payments ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_invoice_payments_biz_invoice
  ON public.invoice_payments (business_id, invoice_id, payment_date DESC);

CREATE INDEX idx_invoice_payments_created_by
  ON public.invoice_payments (created_by);

CREATE POLICY "Members can view invoice payments"
  ON public.invoice_payments
  FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

REVOKE ALL ON TABLE public.invoice_payments FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.invoice_payments TO postgres, service_role;
GRANT SELECT ON TABLE public.invoice_payments TO authenticated;

-- Invoice audit logs (append-only with draft-delete exception)
CREATE TABLE public.invoice_audit_logs (
  id          uuid        NOT NULL DEFAULT gen_random_uuid(),
  business_id uuid        NOT NULL,
  invoice_id  uuid        NOT NULL,
  action      text        NOT NULL,
  actor_id    uuid        NOT NULL,
  details     jsonb       NOT NULL DEFAULT '{}'::jsonb,
  created_at  timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT invoice_audit_logs_pkey PRIMARY KEY (id),
  CONSTRAINT invoice_audit_logs_biz_invoice_fkey
    FOREIGN KEY (business_id, invoice_id) REFERENCES public.invoices(business_id, id) ON DELETE CASCADE,
  CONSTRAINT invoice_audit_logs_actor_fkey
    FOREIGN KEY (actor_id) REFERENCES auth.users(id) ON DELETE RESTRICT,
  CONSTRAINT invoice_audit_logs_action_check
    CHECK (action IN ('draft_created', 'draft_updated', 'issued', 'payment_recorded', 'cancelled'))
);

ALTER TABLE public.invoice_audit_logs ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_invoice_audit_logs_biz_invoice
  ON public.invoice_audit_logs (business_id, invoice_id, created_at ASC);

CREATE INDEX idx_invoice_audit_logs_actor_id
  ON public.invoice_audit_logs (actor_id);

CREATE POLICY "Members can view invoice audit logs"
  ON public.invoice_audit_logs
  FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

REVOKE ALL ON TABLE public.invoice_audit_logs FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.invoice_audit_logs TO postgres, service_role;
GRANT SELECT ON TABLE public.invoice_audit_logs TO authenticated;

-- ---------------------------------------------------------------------------
-- 5. Invoice Immutability & Append-Only Triggers
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.enforce_invoice_immutability()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'draft' THEN
      RAISE EXCEPTION 'Issued or cancelled invoices cannot be deleted' USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
  END IF;

  -- Draft updates still cannot mutate identity/tenant keys
  IF OLD.status = 'draft' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.business_id IS DISTINCT FROM OLD.business_id
       OR NEW.created_by IS DISTINCT FROM OLD.created_by
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Invoice identity and tenant columns cannot be modified' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- Outside trusted invoice RPCs, permit ONLY Postgres 17 ON DELETE SET NULL (theme_id) or (customer_id)
  IF current_setting('app.invoice_rpc_active', true) IS DISTINCT FROM 'true' THEN
    IF NEW.id IS NOT DISTINCT FROM OLD.id
       AND NEW.business_id IS NOT DISTINCT FROM OLD.business_id
       AND NEW.invoice_number IS NOT DISTINCT FROM OLD.invoice_number
       AND NEW.financial_year IS NOT DISTINCT FROM OLD.financial_year
       AND NEW.invoice_date IS NOT DISTINCT FROM OLD.invoice_date
       AND NEW.due_date IS NOT DISTINCT FROM OLD.due_date
       AND NEW.status IS NOT DISTINCT FROM OLD.status
       AND NEW.payment_status IS NOT DISTINCT FROM OLD.payment_status
       AND NEW.is_walk_in IS NOT DISTINCT FROM OLD.is_walk_in
       AND NEW.customer_name IS NOT DISTINCT FROM OLD.customer_name
       AND NEW.customer_company IS NOT DISTINCT FROM OLD.customer_company
       AND NEW.customer_phone IS NOT DISTINCT FROM OLD.customer_phone
       AND NEW.customer_email IS NOT DISTINCT FROM OLD.customer_email
       AND NEW.customer_address IS NOT DISTINCT FROM OLD.customer_address
       AND NEW.customer_tax_id IS NOT DISTINCT FROM OLD.customer_tax_id
       AND NEW.gross_amount IS NOT DISTINCT FROM OLD.gross_amount
       AND NEW.item_discount_total IS NOT DISTINCT FROM OLD.item_discount_total
       AND NEW.subtotal IS NOT DISTINCT FROM OLD.subtotal
       AND NEW.overall_discount_type IS NOT DISTINCT FROM OLD.overall_discount_type
       AND NEW.overall_discount_value IS NOT DISTINCT FROM OLD.overall_discount_value
       AND NEW.overall_discount_amount IS NOT DISTINCT FROM OLD.overall_discount_amount
       AND NEW.tax_rate IS NOT DISTINCT FROM OLD.tax_rate
       AND NEW.tax_amount IS NOT DISTINCT FROM OLD.tax_amount
       AND NEW.total_amount IS NOT DISTINCT FROM OLD.total_amount
       AND NEW.amount_received IS NOT DISTINCT FROM OLD.amount_received
       AND NEW.outstanding_amount IS NOT DISTINCT FROM OLD.outstanding_amount
       AND NEW.notes IS NOT DISTINCT FROM OLD.notes
       AND NEW.terms_and_conditions IS NOT DISTINCT FROM OLD.terms_and_conditions
       AND NEW.footer_text IS NOT DISTINCT FROM OLD.footer_text
       AND NEW.business_snapshot IS NOT DISTINCT FROM OLD.business_snapshot
       AND NEW.theme_snapshot IS NOT DISTINCT FROM OLD.theme_snapshot
       AND NEW.stock_deducted IS NOT DISTINCT FROM OLD.stock_deducted
       AND NEW.stock_restored IS NOT DISTINCT FROM OLD.stock_restored
       AND NEW.issue_request_id IS NOT DISTINCT FROM OLD.issue_request_id
       AND NEW.cancel_request_id IS NOT DISTINCT FROM OLD.cancel_request_id
       AND NEW.issued_at IS NOT DISTINCT FROM OLD.issued_at
       AND NEW.issued_by IS NOT DISTINCT FROM OLD.issued_by
       AND NEW.cancelled_at IS NOT DISTINCT FROM OLD.cancelled_at
       AND NEW.cancelled_by IS NOT DISTINCT FROM OLD.cancelled_by
       AND NEW.cancellation_reason IS NOT DISTINCT FROM OLD.cancellation_reason
       AND NEW.created_by IS NOT DISTINCT FROM OLD.created_by
       AND NEW.created_at IS NOT DISTINCT FROM OLD.created_at
       AND (NEW.theme_id IS NULL OR NEW.theme_id IS NOT DISTINCT FROM OLD.theme_id)
       AND (NEW.customer_id IS NULL OR NEW.customer_id IS NOT DISTINCT FROM OLD.customer_id) THEN
      RETURN NEW;
    END IF;

    RAISE EXCEPTION 'Issued and cancelled invoices are immutable and can only transition via invoice RPCs'
      USING ERRCODE = '42501';
  END IF;

  -- Inside trusted invoice RPCs: cancelled invoices are permanently immutable
  IF OLD.status = 'cancelled' THEN
    RAISE EXCEPTION 'Cancelled invoices are permanently immutable' USING ERRCODE = '42501';
  END IF;

  -- Inside trusted invoice RPCs: issued invoices may only update payment totals or transition to cancelled
  IF OLD.status = 'issued' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.business_id IS DISTINCT FROM OLD.business_id
       OR NEW.theme_id IS DISTINCT FROM OLD.theme_id
       OR NEW.customer_id IS DISTINCT FROM OLD.customer_id
       OR NEW.invoice_number IS DISTINCT FROM OLD.invoice_number
       OR NEW.financial_year IS DISTINCT FROM OLD.financial_year
       OR NEW.invoice_date IS DISTINCT FROM OLD.invoice_date
       OR NEW.due_date IS DISTINCT FROM OLD.due_date
       OR NEW.is_walk_in IS DISTINCT FROM OLD.is_walk_in
       OR NEW.customer_name IS DISTINCT FROM OLD.customer_name
       OR NEW.customer_company IS DISTINCT FROM OLD.customer_company
       OR NEW.customer_phone IS DISTINCT FROM OLD.customer_phone
       OR NEW.customer_email IS DISTINCT FROM OLD.customer_email
       OR NEW.customer_address IS DISTINCT FROM OLD.customer_address
       OR NEW.customer_tax_id IS DISTINCT FROM OLD.customer_tax_id
       OR NEW.gross_amount IS DISTINCT FROM OLD.gross_amount
       OR NEW.item_discount_total IS DISTINCT FROM OLD.item_discount_total
       OR NEW.subtotal IS DISTINCT FROM OLD.subtotal
       OR NEW.overall_discount_type IS DISTINCT FROM OLD.overall_discount_type
       OR NEW.overall_discount_value IS DISTINCT FROM OLD.overall_discount_value
       OR NEW.overall_discount_amount IS DISTINCT FROM OLD.overall_discount_amount
       OR NEW.tax_rate IS DISTINCT FROM OLD.tax_rate
       OR NEW.tax_amount IS DISTINCT FROM OLD.tax_amount
       OR NEW.total_amount IS DISTINCT FROM OLD.total_amount
       OR NEW.notes IS DISTINCT FROM OLD.notes
       OR NEW.terms_and_conditions IS DISTINCT FROM OLD.terms_and_conditions
       OR NEW.footer_text IS DISTINCT FROM OLD.footer_text
       OR NEW.business_snapshot IS DISTINCT FROM OLD.business_snapshot
       OR NEW.theme_snapshot IS DISTINCT FROM OLD.theme_snapshot
       OR NEW.stock_deducted IS DISTINCT FROM OLD.stock_deducted
       OR NEW.issue_request_id IS DISTINCT FROM OLD.issue_request_id
       OR NEW.issued_at IS DISTINCT FROM OLD.issued_at
       OR NEW.issued_by IS DISTINCT FROM OLD.issued_by
       OR NEW.created_by IS DISTINCT FROM OLD.created_by
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
       OR NEW.status NOT IN ('issued', 'cancelled') THEN
      RAISE EXCEPTION 'Core invoice fields and snapshots cannot be modified after issuance'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.status = 'issued' THEN
      IF NEW.cancel_request_id IS DISTINCT FROM OLD.cancel_request_id
         OR NEW.cancelled_at IS DISTINCT FROM OLD.cancelled_at
         OR NEW.cancelled_by IS DISTINCT FROM OLD.cancelled_by
         OR NEW.cancellation_reason IS DISTINCT FROM OLD.cancellation_reason
         OR NEW.stock_restored IS DISTINCT FROM OLD.stock_restored THEN
        RAISE EXCEPTION 'Cancellation fields cannot be modified while invoice remains issued'
          USING ERRCODE = '42501';
      END IF;
    ELSIF NEW.status = 'cancelled' THEN
      IF NEW.amount_received IS DISTINCT FROM OLD.amount_received
         OR NEW.outstanding_amount IS DISTINCT FROM 0::numeric(12,2)
         OR NEW.stock_restored IS DISTINCT FROM true THEN
        RAISE EXCEPTION 'Invalid cancellation transition state' USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_invoice_immutability() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enforce_invoice_immutability() TO postgres, service_role;

-- Alphabetically 'i' < 'u', so trg_invoices_immutability runs before trg_invoices_updated_at
DROP TRIGGER IF EXISTS trg_invoices_immutability ON public.invoices;
CREATE TRIGGER trg_invoices_immutability
  BEFORE UPDATE OR DELETE ON public.invoices
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_invoice_immutability();

DROP TRIGGER IF EXISTS trg_invoices_updated_at ON public.invoices;
CREATE TRIGGER trg_invoices_updated_at
  BEFORE UPDATE ON public.invoices
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.enforce_invoice_items_immutability()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  v_status text;
  v_inv_id uuid;
BEGIN
  v_inv_id := COALESCE(NEW.invoice_id, OLD.invoice_id);
  SELECT status INTO v_status
  FROM public.invoices
  WHERE id = v_inv_id;

  IF v_status IS DISTINCT FROM 'draft' THEN
    IF TG_OP = 'UPDATE'
       AND current_setting('app.invoice_rpc_active', true) = 'true'
       AND v_status = 'issued'
       AND NEW.id IS NOT DISTINCT FROM OLD.id
       AND NEW.business_id IS NOT DISTINCT FROM OLD.business_id
       AND NEW.invoice_id IS NOT DISTINCT FROM OLD.invoice_id
       AND NEW.product_id IS NOT DISTINCT FROM OLD.product_id
       AND NEW.sort_order IS NOT DISTINCT FROM OLD.sort_order
       AND NEW.product_name_snapshot IS NOT DISTINCT FROM OLD.product_name_snapshot
       AND NEW.sku_snapshot IS NOT DISTINCT FROM OLD.sku_snapshot
       AND NEW.stock_unit_snapshot IS NOT DISTINCT FROM OLD.stock_unit_snapshot
       AND NEW.master_unit_price IS NOT DISTINCT FROM OLD.master_unit_price
       AND NEW.unit_price IS NOT DISTINCT FROM OLD.unit_price
       AND NEW.quantity IS NOT DISTINCT FROM OLD.quantity
       AND NEW.discount_type IS NOT DISTINCT FROM OLD.discount_type
       AND NEW.discount_value IS NOT DISTINCT FROM OLD.discount_value
       AND NEW.discount_amount IS NOT DISTINCT FROM OLD.discount_amount
       AND NEW.line_gross IS NOT DISTINCT FROM OLD.line_gross
       AND NEW.line_total IS NOT DISTINCT FROM OLD.line_total
       AND NEW.created_at IS NOT DISTINCT FROM OLD.created_at
       AND (
         (OLD.issue_movement_id IS NULL AND NEW.issue_movement_id IS NOT NULL AND NEW.restore_movement_id IS NOT DISTINCT FROM OLD.restore_movement_id)
         OR
         (OLD.restore_movement_id IS NULL AND NEW.restore_movement_id IS NOT NULL AND NEW.issue_movement_id IS NOT DISTINCT FROM OLD.issue_movement_id)
       ) THEN
      RETURN NEW;
    END IF;

    RAISE EXCEPTION 'Line items of issued or cancelled invoices are immutable'
      USING ERRCODE = '42501';
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_invoice_items_immutability() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enforce_invoice_items_immutability() TO postgres, service_role;

DROP TRIGGER IF EXISTS trg_invoice_items_immutability ON public.invoice_items;
CREATE TRIGGER trg_invoice_items_immutability
  BEFORE INSERT OR UPDATE OR DELETE ON public.invoice_items
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_invoice_items_immutability();

CREATE OR REPLACE FUNCTION public.prevent_invoice_ledger_mutation()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $$
BEGIN
  IF TG_TABLE_NAME = 'invoice_audit_logs'
     AND TG_OP = 'DELETE'
     AND current_setting('app.invoice_draft_delete_active', true) = 'true' THEN
    IF EXISTS (
      SELECT 1
      FROM public.invoices
      WHERE id = OLD.invoice_id
        AND business_id = OLD.business_id
        AND status = 'draft'
    ) THEN
      RETURN OLD;
    END IF;
  END IF;

  RAISE EXCEPTION '% is append-only and cannot be updated or deleted', TG_TABLE_NAME
    USING ERRCODE = '42501';
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_invoice_ledger_mutation() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prevent_invoice_ledger_mutation() TO postgres, service_role;

DROP TRIGGER IF EXISTS trg_invoice_payments_immutable ON public.invoice_payments;
CREATE TRIGGER trg_invoice_payments_immutable
  BEFORE UPDATE OR DELETE ON public.invoice_payments
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_invoice_ledger_mutation();

DROP TRIGGER IF EXISTS trg_invoice_audit_logs_immutable ON public.invoice_audit_logs;
CREATE TRIGGER trg_invoice_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.invoice_audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_invoice_ledger_mutation();

-- ---------------------------------------------------------------------------
-- 6. Extend create_business_workspace to Seed Default Invoice Theme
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

  PERFORM set_config('app.theme_default_rpc_active', 'true', true);
  INSERT INTO public.invoice_themes (
    business_id,
    name,
    template_key,
    is_default,
    primary_color,
    accent_color,
    text_color,
    muted_color,
    surface_color,
    font_family,
    logo_position,
    signature_position,
    signature_label,
    header_text,
    show_bank_details,
    show_upi_details,
    show_sku_column
  )
  VALUES (
    v_business.id,
    'Classic Corporate',
    'classic_corporate',
    true,
    '#002848',
    '#009898',
    '#0F172A',
    '#64748B',
    '#F8FAFC',
    'manrope',
    'left',
    'right',
    'Authorised Signatory',
    'INVOICE',
    true,
    true,
    true
  );
  PERFORM set_config('app.theme_default_rpc_active', 'false', true);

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

-- ---------------------------------------------------------------------------
-- 7. Invoice & Theme RPCs (SECURITY DEFINER)
-- ---------------------------------------------------------------------------

-- 7A. Save or Update Draft Invoice (owner, admin, staff)
CREATE OR REPLACE FUNCTION public.save_invoice_draft(
  p_business_id uuid,
  p_payload     jsonb,
  p_invoice_id  uuid DEFAULT NULL
)
  RETURNS public.invoices
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  v_user_id           uuid;
  v_invoice_id        uuid;
  v_payload_id        uuid;
  v_existing          public.invoices;
  v_biz               public.businesses;
  v_settings          public.business_settings;
  v_theme_id          uuid;
  v_invoice_date      date;
  v_due_date          date;
  v_is_walk_in        boolean;
  v_save_customer     boolean;
  v_customer_id       uuid;
  v_customer          public.customers;
  v_customer_name     text;
  v_customer_company  text;
  v_customer_phone    text;
  v_customer_email    text;
  v_customer_address  text;
  v_customer_tax_id   text;
  v_overall_disc_type text;
  v_overall_disc_val  numeric(12,2);
  v_overall_disc_amt  numeric(12,2);
  v_gross_amount      numeric(12,2) := 0;
  v_item_disc_total   numeric(12,2) := 0;
  v_subtotal          numeric(12,2) := 0;
  v_taxable_amount    numeric(12,2) := 0;
  v_tax_rate          numeric(5,2)  := 0;
  v_tax_amount        numeric(12,2) := 0;
  v_total_amount      numeric(12,2) := 0;
  v_items             jsonb;
  v_item              jsonb;
  v_idx               integer := 0;
  v_prod              record;
  v_raw_qty           numeric;
  v_qty               numeric(12,3);
  v_raw_unit_price    numeric;
  v_unit_price        numeric(12,2);
  v_line_disc_type    text;
  v_line_disc_val     numeric(12,2);
  v_line_gross        numeric(12,2);
  v_line_disc_amt     numeric(12,2);
  v_line_total        numeric(12,2);
  v_notes             text;
  v_terms             text;
  v_footer            text;
  v_result            public.invoices;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_business_id IS NULL THEN
    RAISE EXCEPTION 'business_id is required' USING ERRCODE = '22023';
  END IF;

  IF NOT public.has_business_role(p_business_id, ARRAY['owner', 'admin', 'staff']) THEN
    RAISE EXCEPTION 'Workspace staff or higher privileges required to save invoice drafts'
      USING ERRCODE = '42501';
  END IF;

  IF p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object' THEN
    RAISE EXCEPTION 'payload must be a JSON object' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_biz
  FROM public.businesses
  WHERE id = p_business_id
    AND is_active = true
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Active business not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_settings
  FROM public.business_settings
  WHERE business_id = p_business_id
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Business settings not found' USING ERRCODE = 'P0002';
  END IF;

  v_payload_id := NULLIF(btrim(COALESCE(p_payload->>'id', '')), '')::uuid;
  IF p_invoice_id IS NOT NULL AND v_payload_id IS NOT NULL AND p_invoice_id <> v_payload_id THEN
    RAISE EXCEPTION 'Conflicting invoice_id parameter and payload.id' USING ERRCODE = '22023';
  END IF;
  v_invoice_id := COALESCE(p_invoice_id, v_payload_id);

  IF v_invoice_id IS NOT NULL THEN
    SELECT * INTO v_existing
    FROM public.invoices
    WHERE id = v_invoice_id
      AND business_id = p_business_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Draft invoice not found in this business' USING ERRCODE = 'P0002';
    END IF;

    IF v_existing.status <> 'draft' THEN
      RAISE EXCEPTION 'Only draft invoices can be edited. Issued or cancelled invoices are immutable.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  -- Validate theme_id belongs to p_business_id (or fall back to default theme)
  v_theme_id := NULLIF(btrim(COALESCE(p_payload->>'theme_id', '')), '')::uuid;
  IF v_theme_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.invoice_themes
      WHERE id = v_theme_id
        AND business_id = p_business_id
    ) THEN
      RAISE EXCEPTION 'Selected invoice theme does not belong to this business'
        USING ERRCODE = '22023';
    END IF;
  ELSE
    SELECT id INTO v_theme_id
    FROM public.invoice_themes
    WHERE business_id = p_business_id
      AND is_default = true
    LIMIT 1;
  END IF;

  v_invoice_date := COALESCE(
    NULLIF(btrim(COALESCE(p_payload->>'invoice_date', '')), '')::date,
    CURRENT_DATE
  );
  IF v_invoice_date < DATE '2000-01-01' THEN
    RAISE EXCEPTION 'invoice_date cannot be earlier than 2000-01-01' USING ERRCODE = '22023';
  END IF;

  v_due_date := NULLIF(btrim(COALESCE(p_payload->>'due_date', '')), '')::date;
  IF v_due_date IS NOT NULL AND v_due_date < v_invoice_date THEN
    RAISE EXCEPTION 'due_date cannot be earlier than invoice_date' USING ERRCODE = '22023';
  END IF;

  -- Customer handling (walk-in clears customer_id to NULL)
  v_is_walk_in := COALESCE((p_payload->>'is_walk_in')::boolean, false);
  v_save_customer := COALESCE((p_payload->>'save_customer')::boolean, false);
  v_customer_id := CASE
    WHEN v_is_walk_in THEN NULL
    ELSE NULLIF(btrim(COALESCE(p_payload->>'customer_id', '')), '')::uuid
  END;

  IF v_customer_id IS NOT NULL THEN
    SELECT * INTO v_customer
    FROM public.customers
    WHERE id = v_customer_id
      AND business_id = p_business_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Selected customer does not belong to this business'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  v_customer_name := NULLIF(btrim(COALESCE(p_payload->>'customer_name', '')), '');
  IF v_customer_name IS NULL AND v_customer.id IS NOT NULL THEN
    v_customer_name := v_customer.name;
  END IF;
  IF v_customer_name IS NULL THEN
    IF v_is_walk_in THEN
      v_customer_name := 'Walk-in Customer';
    ELSE
      RAISE EXCEPTION 'customer_name is required' USING ERRCODE = '22023';
    END IF;
  END IF;

  v_customer_company := COALESCE(
    NULLIF(btrim(COALESCE(p_payload->>'customer_company', '')), ''),
    v_customer.company_name
  );
  v_customer_phone := COALESCE(
    NULLIF(btrim(COALESCE(p_payload->>'customer_phone', '')), ''),
    v_customer.phone
  );
  v_customer_email := COALESCE(
    NULLIF(btrim(COALESCE(p_payload->>'customer_email', '')), ''),
    v_customer.email
  );
  v_customer_address := COALESCE(
    NULLIF(btrim(COALESCE(p_payload->>'customer_address', '')), ''),
    v_customer.billing_address
  );
  v_customer_tax_id := COALESCE(
    NULLIF(btrim(COALESCE(p_payload->>'customer_tax_id', '')), ''),
    v_customer.tax_id
  );

  IF v_save_customer AND NOT v_is_walk_in AND v_customer_id IS NULL THEN
    INSERT INTO public.customers (
      business_id, name, company_name, phone, email, billing_address, tax_id, created_by
    )
    VALUES (
      p_business_id, v_customer_name, v_customer_company, v_customer_phone, v_customer_email,
      v_customer_address, v_customer_tax_id, v_user_id
    )
    ON CONFLICT (
      business_id,
      lower(btrim(name)),
      COALESCE(NULLIF(regexp_replace(COALESCE(phone, ''), '\D', '', 'g'), ''), '')
    )
    DO UPDATE SET
      company_name    = COALESCE(EXCLUDED.company_name, public.customers.company_name),
      phone           = COALESCE(EXCLUDED.phone, public.customers.phone),
      email           = COALESCE(EXCLUDED.email, public.customers.email),
      billing_address = COALESCE(EXCLUDED.billing_address, public.customers.billing_address),
      tax_id          = COALESCE(EXCLUDED.tax_id, public.customers.tax_id)
    RETURNING id INTO v_customer_id;
  END IF;

  v_items := p_payload->'items';
  IF v_items IS NULL OR jsonb_typeof(v_items) <> 'array' OR jsonb_array_length(v_items) = 0 THEN
    RAISE EXCEPTION 'At least one product line item is required' USING ERRCODE = '22023';
  END IF;

  v_notes := NULLIF(btrim(COALESCE(p_payload->>'notes', '')), '');
  v_terms := NULLIF(btrim(COALESCE(p_payload->>'terms_and_conditions', '')), '');
  v_footer := NULLIF(btrim(COALESCE(p_payload->>'footer_text', '')), '');

  IF v_invoice_id IS NULL THEN
    INSERT INTO public.invoices (
      business_id,
      theme_id,
      customer_id,
      invoice_date,
      due_date,
      status,
      payment_status,
      is_walk_in,
      customer_name,
      customer_company,
      customer_phone,
      customer_email,
      customer_address,
      customer_tax_id,
      notes,
      terms_and_conditions,
      footer_text,
      created_by
    )
    VALUES (
      p_business_id,
      v_theme_id,
      v_customer_id,
      v_invoice_date,
      v_due_date,
      'draft',
      'unpaid',
      v_is_walk_in,
      v_customer_name,
      v_customer_company,
      v_customer_phone,
      v_customer_email,
      v_customer_address,
      v_customer_tax_id,
      v_notes,
      v_terms,
      v_footer,
      v_user_id
    )
    RETURNING id INTO v_invoice_id;
  ELSE
    UPDATE public.invoices
    SET
      theme_id             = v_theme_id,
      customer_id          = v_customer_id,
      invoice_date         = v_invoice_date,
      due_date             = v_due_date,
      is_walk_in           = v_is_walk_in,
      customer_name        = v_customer_name,
      customer_company     = v_customer_company,
      customer_phone       = v_customer_phone,
      customer_email       = v_customer_email,
      customer_address     = v_customer_address,
      customer_tax_id      = v_customer_tax_id,
      notes                = v_notes,
      terms_and_conditions = v_terms,
      footer_text          = v_footer
    WHERE id = v_invoice_id
      AND business_id = p_business_id;

    DELETE FROM public.invoice_items
    WHERE invoice_id = v_invoice_id
      AND business_id = p_business_id;
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(v_items)
  LOOP
    v_idx := v_idx + 1;

    SELECT id, name, sku, stock_unit, price, is_active, archived_at
    INTO v_prod
    FROM public.products
    WHERE id = (v_item->>'product_id')::uuid
      AND business_id = p_business_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product not found in this business at line %', v_idx USING ERRCODE = 'P0002';
    END IF;

    IF v_prod.archived_at IS NOT NULL OR NOT v_prod.is_active THEN
      RAISE EXCEPTION 'Inactive or archived product cannot be added to an invoice: %', v_prod.name
        USING ERRCODE = '22023';
    END IF;

    v_raw_qty := NULLIF(btrim(COALESCE(v_item->>'quantity', '')), '')::numeric;
    IF v_raw_qty IS NULL OR v_raw_qty <= 0 THEN
      RAISE EXCEPTION 'Quantity must be greater than 0 for %', v_prod.name USING ERRCODE = '22023';
    END IF;
    IF v_raw_qty <> ROUND(v_raw_qty, 3) THEN
      RAISE EXCEPTION 'Quantity supports at most 3 decimal places for %', v_prod.name USING ERRCODE = '22023';
    END IF;
    v_qty := v_raw_qty::numeric(12,3);

    -- Explicit unit_price required when products.price IS NULL (never coerce NULL to 0)
    v_raw_unit_price := NULLIF(btrim(COALESCE(v_item->>'unit_price', '')), '')::numeric;
    IF v_raw_unit_price IS NULL THEN
      IF v_prod.price IS NULL THEN
        RAISE EXCEPTION 'Unit price is required for % because it has no default selling price', v_prod.name
          USING ERRCODE = '22023';
      END IF;
      v_unit_price := ROUND(v_prod.price, 2);
    ELSE
      v_unit_price := ROUND(v_raw_unit_price, 2);
    END IF;

    IF v_unit_price < 0 THEN
      RAISE EXCEPTION 'Unit price cannot be negative for %', v_prod.name USING ERRCODE = '22023';
    END IF;

    v_line_disc_type := COALESCE(NULLIF(btrim(COALESCE(v_item->>'discount_type', '')), ''), 'none');
    IF v_line_disc_type NOT IN ('none', 'fixed', 'percent') THEN
      RAISE EXCEPTION 'Invalid line discount_type for %', v_prod.name USING ERRCODE = '22023';
    END IF;

    v_line_disc_val := ROUND(COALESCE(NULLIF(btrim(COALESCE(v_item->>'discount_value', '')), '')::numeric, 0), 2);
    IF v_line_disc_val < 0 OR (v_line_disc_type = 'percent' AND v_line_disc_val > 100) THEN
      RAISE EXCEPTION 'Invalid line discount value for %', v_prod.name USING ERRCODE = '22023';
    END IF;

    v_line_gross := ROUND(v_unit_price * v_qty, 2);

    IF v_line_disc_type = 'none' THEN
      v_line_disc_val := 0;
      v_line_disc_amt := 0;
    ELSIF v_line_disc_type = 'percent' THEN
      v_line_disc_amt := ROUND(v_line_gross * v_line_disc_val / 100.0, 2);
    ELSE
      v_line_disc_amt := LEAST(v_line_gross, v_line_disc_val);
    END IF;

    v_line_total := GREATEST(0, ROUND(v_line_gross - v_line_disc_amt, 2));

    v_gross_amount := v_gross_amount + v_line_gross;
    v_item_disc_total := v_item_disc_total + v_line_disc_amt;
    v_subtotal := v_subtotal + v_line_total;

    INSERT INTO public.invoice_items (
      business_id,
      invoice_id,
      product_id,
      sort_order,
      product_name_snapshot,
      sku_snapshot,
      stock_unit_snapshot,
      master_unit_price,
      unit_price,
      quantity,
      discount_type,
      discount_value,
      discount_amount,
      line_gross,
      line_total
    )
    VALUES (
      p_business_id,
      v_invoice_id,
      v_prod.id,
      v_idx,
      v_prod.name,
      v_prod.sku,
      COALESCE(NULLIF(btrim(v_prod.stock_unit), ''), 'pcs'),
      v_prod.price,
      v_unit_price,
      v_qty,
      v_line_disc_type,
      v_line_disc_val,
      v_line_disc_amt,
      v_line_gross,
      v_line_total
    );
  END LOOP;

  -- Overall discount calculation
  v_overall_disc_type := COALESCE(NULLIF(btrim(COALESCE(p_payload->>'overall_discount_type', '')), ''), 'none');
  IF v_overall_disc_type NOT IN ('none', 'fixed', 'percent') THEN
    RAISE EXCEPTION 'Invalid overall_discount_type' USING ERRCODE = '22023';
  END IF;

  v_overall_disc_val := ROUND(COALESCE(NULLIF(btrim(COALESCE(p_payload->>'overall_discount_value', '')), '')::numeric, 0), 2);
  IF v_overall_disc_val < 0 OR (v_overall_disc_type = 'percent' AND v_overall_disc_val > 100) THEN
    RAISE EXCEPTION 'Invalid overall discount value' USING ERRCODE = '22023';
  END IF;

  IF v_overall_disc_type = 'none' THEN
    v_overall_disc_val := 0;
    v_overall_disc_amt := 0;
  ELSIF v_overall_disc_type = 'percent' THEN
    v_overall_disc_amt := ROUND(v_subtotal * v_overall_disc_val / 100.0, 2);
  ELSE
    v_overall_disc_amt := LEAST(v_subtotal, v_overall_disc_val);
  END IF;

  v_taxable_amount := GREATEST(0, ROUND(v_subtotal - v_overall_disc_amt, 2));

  -- Authoritative tax calculation
  IF v_settings.tax_enabled = true
     AND v_settings.is_tax_registered = true
     AND v_settings.tax_confirmed_with_accountant = true
     AND NULLIF(btrim(COALESCE(v_biz.tax_id, '')), '') IS NOT NULL THEN
    v_tax_rate := ROUND(
      COALESCE(
        NULLIF(btrim(COALESCE(p_payload->>'tax_rate', '')), '')::numeric,
        v_settings.default_tax_rate
      ),
      2
    );
    IF v_tax_rate < 0 OR v_tax_rate > 100 THEN
      RAISE EXCEPTION 'tax_rate must be between 0 and 100' USING ERRCODE = '22023';
    END IF;
    v_tax_amount := ROUND(v_taxable_amount * v_tax_rate / 100.0, 2);
  ELSE
    v_tax_rate := 0;
    v_tax_amount := 0;
  END IF;

  v_total_amount := ROUND(v_taxable_amount + v_tax_amount, 2);

  UPDATE public.invoices
  SET
    gross_amount            = v_gross_amount,
    item_discount_total     = v_item_disc_total,
    subtotal                = v_subtotal,
    overall_discount_type   = v_overall_disc_type,
    overall_discount_value  = v_overall_disc_val,
    overall_discount_amount = v_overall_disc_amt,
    tax_rate                = v_tax_rate,
    tax_amount              = v_tax_amount,
    total_amount            = v_total_amount,
    amount_received         = 0,
    outstanding_amount      = v_total_amount,
    payment_status          = 'unpaid'
  WHERE id = v_invoice_id
    AND business_id = p_business_id
  RETURNING * INTO v_result;

  INSERT INTO public.invoice_audit_logs (business_id, invoice_id, action, actor_id, details)
  VALUES (
    p_business_id,
    v_invoice_id,
    CASE WHEN v_existing.id IS NULL THEN 'draft_created' ELSE 'draft_updated' END,
    v_user_id,
    jsonb_build_object(
      'customer_name', v_customer_name,
      'total_amount', v_total_amount,
      'tax_rate', v_tax_rate,
      'tax_amount', v_tax_amount,
      'item_count', v_idx
    )
  );

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.save_invoice_draft(uuid, jsonb, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_invoice_draft(uuid, jsonb, uuid) TO authenticated, service_role, postgres;

-- 7B. Delete Draft Invoice (owner, admin, staff)
CREATE OR REPLACE FUNCTION public.delete_invoice_draft(
  p_business_id uuid,
  p_invoice_id  uuid
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  v_invoice public.invoices;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_business_id IS NULL OR p_invoice_id IS NULL THEN
    RAISE EXCEPTION 'business_id and invoice_id are required' USING ERRCODE = '22023';
  END IF;

  IF NOT public.has_business_role(p_business_id, ARRAY['owner', 'admin', 'staff']) THEN
    RAISE EXCEPTION 'Workspace staff or higher privileges required to delete draft invoices'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_invoice
  FROM public.invoices
  WHERE id = p_invoice_id
    AND business_id = p_business_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Draft invoice not found in this business' USING ERRCODE = 'P0002';
  END IF;

  IF v_invoice.status <> 'draft' THEN
    RAISE EXCEPTION 'Only draft invoices can be deleted. Issued invoices must be cancelled.'
      USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('app.invoice_draft_delete_active', 'true', true);

  DELETE FROM public.invoice_items
  WHERE invoice_id = p_invoice_id
    AND business_id = p_business_id;

  DELETE FROM public.invoice_audit_logs
  WHERE invoice_id = p_invoice_id
    AND business_id = p_business_id;

  DELETE FROM public.invoices
  WHERE id = p_invoice_id
    AND business_id = p_business_id;

  PERFORM set_config('app.invoice_draft_delete_active', 'false', true);
END;
$$;

REVOKE ALL ON FUNCTION public.delete_invoice_draft(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_invoice_draft(uuid, uuid) TO authenticated, service_role, postgres;

-- 7C. Issue Draft Invoice Atomically (owner, admin, staff)
CREATE OR REPLACE FUNCTION public.issue_invoice(
  p_business_id      uuid,
  p_invoice_id       uuid,
  p_issue_request_id uuid
)
  RETURNS public.invoices
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  v_user_id        uuid;
  v_existing_req   public.invoices;
  v_invoice        public.invoices;
  v_biz            public.businesses;
  v_settings       public.business_settings;
  v_theme          public.invoice_themes;
  v_fy             text;
  v_seq_num        integer;
  v_invoice_number text;
  v_item           record;
  v_move_req_id    uuid;
  v_movement       public.inventory_movements;
  v_biz_snapshot   jsonb;
  v_theme_snapshot jsonb;
  v_resolved_terms text;
  v_resolved_foot  text;
  v_result         public.invoices;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_business_id IS NULL OR p_invoice_id IS NULL OR p_issue_request_id IS NULL THEN
    RAISE EXCEPTION 'business_id, invoice_id, and issue_request_id are required'
      USING ERRCODE = '22023';
  END IF;

  IF NOT public.has_business_role(p_business_id, ARRAY['owner', 'admin', 'staff']) THEN
    RAISE EXCEPTION 'Workspace staff or higher privileges required to issue invoices'
      USING ERRCODE = '42501';
  END IF;

  -- Serialize concurrent attempts by request ID and invoice ID
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_business_id::text || ':' || p_issue_request_id::text, 1)
  );
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_business_id::text || ':' || p_invoice_id::text, 2)
  );

  -- Business-scoped idempotency check
  SELECT * INTO v_existing_req
  FROM public.invoices
  WHERE business_id = p_business_id
    AND issue_request_id = p_issue_request_id;

  IF FOUND THEN
    IF v_existing_req.id <> p_invoice_id THEN
      RAISE EXCEPTION 'Idempotency conflict: issue_request_id already used for a different invoice'
        USING ERRCODE = '23505';
    END IF;
    RETURN v_existing_req;
  END IF;

  SELECT * INTO v_invoice
  FROM public.invoices
  WHERE id = p_invoice_id
    AND business_id = p_business_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invoice not found in this business' USING ERRCODE = 'P0002';
  END IF;

  IF v_invoice.status = 'issued' THEN
    RAISE EXCEPTION 'Invoice % has already been issued', v_invoice.invoice_number
      USING ERRCODE = '23505';
  END IF;

  IF v_invoice.status = 'cancelled' THEN
    RAISE EXCEPTION 'Cancelled invoices cannot be issued' USING ERRCODE = '22023';
  END IF;

  IF v_invoice.stock_deducted THEN
    RAISE EXCEPTION 'Stock has already been deducted for this invoice' USING ERRCODE = '23505';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.invoice_items
    WHERE invoice_id = v_invoice.id
      AND business_id = p_business_id
  ) THEN
    RAISE EXCEPTION 'Cannot issue an invoice without line items' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_biz
  FROM public.businesses
  WHERE id = p_business_id
  FOR SHARE;

  IF NOT FOUND OR NOT v_biz.is_active THEN
    RAISE EXCEPTION 'Business workspace is inactive or missing' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_settings
  FROM public.business_settings
  WHERE business_id = p_business_id
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Business settings missing' USING ERRCODE = 'P0002';
  END IF;

  -- Enforce tax consistency before issuing
  IF NOT v_settings.tax_enabled AND (v_invoice.tax_amount <> 0 OR v_invoice.tax_rate <> 0) THEN
    RAISE EXCEPTION 'Tax cannot be charged while tax invoicing is disabled in business settings'
      USING ERRCODE = '22023';
  END IF;

  IF v_settings.tax_enabled THEN
    IF NOT v_settings.is_tax_registered
       OR NOT v_settings.tax_confirmed_with_accountant
       OR NULLIF(btrim(COALESCE(v_biz.tax_id, '')), '') IS NULL THEN
      RAISE EXCEPTION 'Tax invoicing requires tax registration, accountant confirmation, and a saved business Tax ID'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  -- Resolve design theme snapshot
  IF v_invoice.theme_id IS NOT NULL THEN
    SELECT * INTO v_theme
    FROM public.invoice_themes
    WHERE id = v_invoice.theme_id
      AND business_id = p_business_id;
  END IF;

  IF v_theme.id IS NULL THEN
    SELECT * INTO v_theme
    FROM public.invoice_themes
    WHERE business_id = p_business_id
      AND is_default = true
    LIMIT 1;
  END IF;

  -- Generate sequential invoice number per business & FY
  v_fy := public.get_financial_year(v_invoice.invoice_date, v_settings.financial_year_type);

  INSERT INTO public.invoice_sequences (business_id, financial_year, last_number)
  VALUES (p_business_id, v_fy, 0)
  ON CONFLICT (business_id, financial_year) DO NOTHING;

  SELECT last_number INTO v_seq_num
  FROM public.invoice_sequences
  WHERE business_id = p_business_id
    AND financial_year = v_fy
  FOR UPDATE;

  v_seq_num := v_seq_num + 1;

  UPDATE public.invoice_sequences
  SET last_number = v_seq_num
  WHERE business_id = p_business_id
    AND financial_year = v_fy;

  v_invoice_number := v_settings.invoice_prefix || '/' || v_fy || '/' ||
    lpad(v_seq_num::text, GREATEST(4, length(v_seq_num::text)), '0');

  -- Activate trusted invoice RPC context & deduct stock in deterministic product_id order
  PERFORM set_config('app.invoice_rpc_active', 'true', true);

  FOR v_item IN
    SELECT ii.*
    FROM public.invoice_items ii
    WHERE ii.invoice_id = v_invoice.id
      AND ii.business_id = p_business_id
    ORDER BY ii.product_id ASC, ii.sort_order ASC, ii.id ASC
  LOOP
    v_move_req_id := md5(
      'invoice_issue:' || p_business_id::text || ':' || p_invoice_id::text || ':' || v_item.id::text
    )::uuid;

    SELECT * INTO v_movement
    FROM public.record_inventory_movement(
      p_business_id,
      v_item.product_id,
      'invoice_sale',
      -v_item.quantity,
      'Invoice ' || v_invoice_number || ' issued (' || v_invoice.customer_name || ')',
      v_move_req_id
    );

    UPDATE public.invoice_items
    SET issue_movement_id = v_movement.id
    WHERE id = v_item.id
      AND business_id = p_business_id;
  END LOOP;

  -- Freeze business snapshot (mask tax_id when tax_enabled = false)
  v_biz_snapshot := jsonb_build_object(
    'id', v_biz.id,
    'name', v_biz.name,
    'slug', v_biz.slug,
    'legal_name', v_biz.legal_name,
    'tagline', v_biz.tagline,
    'address_line1', v_biz.address_line1,
    'address_line2', v_biz.address_line2,
    'city', v_biz.city,
    'state', v_biz.state,
    'postal_code', v_biz.postal_code,
    'country', v_biz.country,
    'phone', v_biz.phone,
    'email', v_biz.email,
    'website', v_biz.website,
    'tax_id', CASE WHEN v_settings.tax_enabled THEN v_biz.tax_id ELSE NULL END,
    'pan', v_biz.pan,
    'state_code', v_biz.state_code,
    'bank_name', v_biz.bank_name,
    'bank_account_name', v_biz.bank_account_name,
    'bank_account_number', v_biz.bank_account_number,
    'bank_routing_code', v_biz.bank_routing_code,
    'upi_id', v_biz.upi_id,
    'currency_code', v_settings.currency_code,
    'currency_locale', v_settings.currency_locale,
    'tax_label', v_settings.tax_label,
    'is_tax_registered', v_settings.is_tax_registered,
    'tax_enabled', v_settings.tax_enabled
  );

  v_resolved_foot := COALESCE(v_invoice.footer_text, v_theme.footer_text, v_settings.default_footer);
  v_resolved_terms := COALESCE(v_invoice.terms_and_conditions, v_theme.terms_and_conditions, v_settings.default_terms);

  IF v_theme.id IS NOT NULL THEN
    v_theme_snapshot := jsonb_build_object(
      'id', v_theme.id,
      'name', v_theme.name,
      'template_key', v_theme.template_key,
      'primary_color', v_theme.primary_color,
      'accent_color', v_theme.accent_color,
      'text_color', v_theme.text_color,
      'muted_color', v_theme.muted_color,
      'surface_color', v_theme.surface_color,
      'font_family', v_theme.font_family,
      'logo_url', v_theme.logo_url,
      'logo_position', v_theme.logo_position,
      'signature_url', v_theme.signature_url,
      'signature_position', v_theme.signature_position,
      'signature_label', v_theme.signature_label,
      'background_image_url', v_theme.background_image_url,
      'background_opacity', v_theme.background_opacity,
      'watermark_logo_url', v_theme.watermark_logo_url,
      'watermark_opacity', v_theme.watermark_opacity,
      'watermark_size', v_theme.watermark_size,
      'watermark_position', v_theme.watermark_position,
      'header_text', v_theme.header_text,
      'footer_text', v_resolved_foot,
      'terms_and_conditions', v_resolved_terms,
      'show_bank_details', v_theme.show_bank_details,
      'show_upi_details', v_theme.show_upi_details,
      'show_sku_column', v_theme.show_sku_column
    );
  ELSE
    v_theme_snapshot := jsonb_build_object(
      'id', NULL,
      'name', 'Classic Corporate',
      'template_key', 'classic_corporate',
      'primary_color', '#002848',
      'accent_color', '#009898',
      'text_color', '#0F172A',
      'muted_color', '#64748B',
      'surface_color', '#F8FAFC',
      'font_family', 'manrope',
      'logo_url', NULL,
      'logo_position', 'left',
      'signature_url', NULL,
      'signature_position', 'right',
      'signature_label', 'Authorised Signatory',
      'background_image_url', NULL,
      'background_opacity', 0.08,
      'watermark_logo_url', NULL,
      'watermark_opacity', 0.06,
      'watermark_size', 260,
      'watermark_position', 'center',
      'header_text', 'INVOICE',
      'footer_text', v_resolved_foot,
      'terms_and_conditions', v_resolved_terms,
      'show_bank_details', true,
      'show_upi_details', true,
      'show_sku_column', true
    );
  END IF;

  UPDATE public.invoices
  SET
    status             = 'issued',
    invoice_number     = v_invoice_number,
    financial_year     = v_fy,
    issue_request_id   = p_issue_request_id,
    issued_at          = now(),
    issued_by          = v_user_id,
    stock_deducted     = true,
    outstanding_amount = GREATEST(0, total_amount - amount_received),
    payment_status     = CASE
      WHEN total_amount = 0 OR amount_received >= total_amount THEN 'paid'
      WHEN amount_received > 0 THEN 'partial'
      ELSE 'unpaid'
    END,
    business_snapshot  = v_biz_snapshot,
    theme_snapshot     = v_theme_snapshot
  WHERE id = v_invoice.id
    AND business_id = p_business_id
  RETURNING * INTO v_result;

  PERFORM set_config('app.invoice_rpc_active', 'false', true);

  INSERT INTO public.invoice_audit_logs (business_id, invoice_id, action, actor_id, details)
  VALUES (
    p_business_id,
    v_invoice.id,
    'issued',
    v_user_id,
    jsonb_build_object(
      'invoice_number', v_invoice_number,
      'financial_year', v_fy,
      'total_amount', v_result.total_amount
    )
  );

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.issue_invoice(uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.issue_invoice(uuid, uuid, uuid) TO authenticated, service_role, postgres;

-- 7D. Record Invoice Payment (owner, admin, staff)
CREATE OR REPLACE FUNCTION public.record_invoice_payment(
  p_business_id       uuid,
  p_invoice_id        uuid,
  p_amount            numeric,
  p_payment_date      date,
  p_payment_method    text,
  p_reference_number  text DEFAULT NULL,
  p_notes             text DEFAULT NULL,
  p_client_request_id uuid DEFAULT gen_random_uuid()
)
  RETURNS public.invoice_payments
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  v_user_id         uuid;
  v_req_id          uuid;
  v_clean_amount    numeric(12,2);
  v_existing        public.invoice_payments;
  v_invoice         public.invoices;
  v_new_received    numeric(12,2);
  v_new_outstanding numeric(12,2);
  v_new_pay_status  text;
  v_payment         public.invoice_payments;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_business_id IS NULL OR p_invoice_id IS NULL THEN
    RAISE EXCEPTION 'business_id and invoice_id are required' USING ERRCODE = '22023';
  END IF;

  IF NOT public.has_business_role(p_business_id, ARRAY['owner', 'admin', 'staff']) THEN
    RAISE EXCEPTION 'Workspace staff or higher privileges required to record payments'
      USING ERRCODE = '42501';
  END IF;

  v_req_id := COALESCE(p_client_request_id, gen_random_uuid());

  v_clean_amount := ROUND(COALESCE(p_amount, 0), 2);
  IF v_clean_amount <= 0 THEN
    RAISE EXCEPTION 'Payment amount must be greater than 0' USING ERRCODE = '22023';
  END IF;

  IF p_payment_method IS NULL
     OR p_payment_method NOT IN ('Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Other') THEN
    RAISE EXCEPTION 'Invalid payment_method: %', p_payment_method USING ERRCODE = '22023';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_business_id::text || ':' || v_req_id::text, 3)
  );

  SELECT * INTO v_existing
  FROM public.invoice_payments
  WHERE business_id = p_business_id
    AND client_request_id = v_req_id;

  IF FOUND THEN
    IF v_existing.invoice_id IS DISTINCT FROM p_invoice_id
       OR v_existing.amount IS DISTINCT FROM v_clean_amount
       OR v_existing.payment_method IS DISTINCT FROM p_payment_method THEN
      RAISE EXCEPTION 'Idempotency conflict: client_request_id already used for another payment'
        USING ERRCODE = '23505';
    END IF;
    RETURN v_existing;
  END IF;

  SELECT * INTO v_invoice
  FROM public.invoices
  WHERE id = p_invoice_id
    AND business_id = p_business_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invoice not found in this business' USING ERRCODE = 'P0002';
  END IF;

  IF v_invoice.status <> 'issued' THEN
    RAISE EXCEPTION 'Payments can only be recorded on issued invoices (current status: %)', v_invoice.status
      USING ERRCODE = '22023';
  END IF;

  IF v_invoice.amount_received + v_clean_amount > v_invoice.total_amount THEN
    RAISE EXCEPTION 'Payment exceeds remaining outstanding balance of %', v_invoice.outstanding_amount
      USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('app.invoice_rpc_active', 'true', true);

  INSERT INTO public.invoice_payments (
    business_id,
    invoice_id,
    amount,
    payment_date,
    payment_method,
    reference_number,
    notes,
    client_request_id,
    created_by
  )
  VALUES (
    p_business_id,
    p_invoice_id,
    v_clean_amount,
    COALESCE(p_payment_date, CURRENT_DATE),
    p_payment_method,
    NULLIF(btrim(COALESCE(p_reference_number, '')), ''),
    NULLIF(btrim(COALESCE(p_notes, '')), ''),
    v_req_id,
    v_user_id
  )
  RETURNING * INTO v_payment;

  v_new_received := ROUND(v_invoice.amount_received + v_clean_amount, 2);
  v_new_outstanding := GREATEST(0, ROUND(v_invoice.total_amount - v_new_received, 2));
  v_new_pay_status := CASE
    WHEN v_new_outstanding = 0 THEN 'paid'
    WHEN v_new_received > 0 THEN 'partial'
    ELSE 'unpaid'
  END;

  UPDATE public.invoices
  SET
    amount_received    = v_new_received,
    outstanding_amount = v_new_outstanding,
    payment_status     = v_new_pay_status
  WHERE id = p_invoice_id
    AND business_id = p_business_id;

  PERFORM set_config('app.invoice_rpc_active', 'false', true);

  INSERT INTO public.invoice_audit_logs (business_id, invoice_id, action, actor_id, details)
  VALUES (
    p_business_id,
    p_invoice_id,
    'payment_recorded',
    v_user_id,
    jsonb_build_object(
      'payment_id', v_payment.id,
      'amount', v_clean_amount,
      'payment_method', p_payment_method,
      'payment_date', v_payment.payment_date,
      'reference_number', v_payment.reference_number,
      'payment_status', v_new_pay_status
    )
  );

  RETURN v_payment;
END;
$$;

REVOKE ALL ON FUNCTION public.record_invoice_payment(uuid, uuid, numeric, date, text, text, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_invoice_payment(uuid, uuid, numeric, date, text, text, text, uuid) TO authenticated, service_role, postgres;

-- 7E. Cancel Issued Invoice (owner or admin only; blocked if amount_received > 0)
CREATE OR REPLACE FUNCTION public.cancel_invoice(
  p_business_id           uuid,
  p_invoice_id            uuid,
  p_reason                text,
  p_confirm_restore_stock boolean,
  p_cancel_request_id     uuid
)
  RETURNS public.invoices
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  v_user_id      uuid;
  v_clean_reason text;
  v_existing_req public.invoices;
  v_invoice      public.invoices;
  v_item         record;
  v_restore_req  uuid;
  v_movement     public.inventory_movements;
  v_result       public.invoices;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_business_id IS NULL OR p_invoice_id IS NULL OR p_cancel_request_id IS NULL THEN
    RAISE EXCEPTION 'business_id, invoice_id, and cancel_request_id are required'
      USING ERRCODE = '22023';
  END IF;

  IF NOT public.has_business_role(p_business_id, ARRAY['owner', 'admin']) THEN
    RAISE EXCEPTION 'Owner or admin privileges required to cancel invoices'
      USING ERRCODE = '42501';
  END IF;

  v_clean_reason := NULLIF(btrim(COALESCE(p_reason, '')), '');
  IF v_clean_reason IS NULL THEN
    RAISE EXCEPTION 'A cancellation reason is required' USING ERRCODE = '22023';
  END IF;

  IF p_confirm_restore_stock IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Explicit confirmation is required before restoring stock for a cancelled invoice'
      USING ERRCODE = '22023';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_business_id::text || ':' || p_cancel_request_id::text, 4)
  );
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_business_id::text || ':' || p_invoice_id::text, 5)
  );

  SELECT * INTO v_existing_req
  FROM public.invoices
  WHERE business_id = p_business_id
    AND cancel_request_id = p_cancel_request_id;

  IF FOUND THEN
    IF v_existing_req.id <> p_invoice_id THEN
      RAISE EXCEPTION 'Idempotency conflict: cancel_request_id already used for another invoice'
        USING ERRCODE = '23505';
    END IF;
    RETURN v_existing_req;
  END IF;

  SELECT * INTO v_invoice
  FROM public.invoices
  WHERE id = p_invoice_id
    AND business_id = p_business_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invoice not found in this business' USING ERRCODE = 'P0002';
  END IF;

  IF v_invoice.status = 'draft' THEN
    RAISE EXCEPTION 'Draft invoices cannot be cancelled; edit or delete the draft instead'
      USING ERRCODE = '22023';
  END IF;

  IF v_invoice.status = 'cancelled' OR v_invoice.stock_restored THEN
    RAISE EXCEPTION 'Invoice % is already cancelled and stock restoration has already completed',
      v_invoice.invoice_number
      USING ERRCODE = '23505';
  END IF;

  -- Block cancelling invoices that already have recorded payments
  IF v_invoice.amount_received > 0 THEN
    RAISE EXCEPTION 'Cannot cancel an invoice that already has recorded payments'
      USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('app.invoice_rpc_active', 'true', true);

  IF v_invoice.stock_deducted THEN
    FOR v_item IN
      SELECT ii.*
      FROM public.invoice_items ii
      WHERE ii.invoice_id = v_invoice.id
        AND ii.business_id = p_business_id
        AND ii.restore_movement_id IS NULL
      ORDER BY ii.product_id ASC, ii.sort_order ASC, ii.id ASC
    LOOP
      v_restore_req := md5(
        'invoice_cancel:' || p_business_id::text || ':' || p_invoice_id::text || ':' || v_item.id::text
      )::uuid;

      SELECT * INTO v_movement
      FROM public.record_inventory_movement(
        p_business_id,
        v_item.product_id,
        'invoice_cancellation',
        v_item.quantity,
        'Cancelled Invoice ' || v_invoice.invoice_number || ': ' || v_clean_reason,
        v_restore_req
      );

      UPDATE public.invoice_items
      SET restore_movement_id = v_movement.id
      WHERE id = v_item.id
        AND business_id = p_business_id;
    END LOOP;
  END IF;

  UPDATE public.invoices
  SET
    status              = 'cancelled',
    cancel_request_id   = p_cancel_request_id,
    cancelled_at        = now(),
    cancelled_by        = v_user_id,
    cancellation_reason = v_clean_reason,
    stock_restored      = true,
    outstanding_amount  = 0
  WHERE id = v_invoice.id
    AND business_id = p_business_id
  RETURNING * INTO v_result;

  PERFORM set_config('app.invoice_rpc_active', 'false', true);

  INSERT INTO public.invoice_audit_logs (business_id, invoice_id, action, actor_id, details)
  VALUES (
    p_business_id,
    v_invoice.id,
    'cancelled',
    v_user_id,
    jsonb_build_object(
      'invoice_number', v_invoice.invoice_number,
      'reason', v_clean_reason,
      'stock_restored', true
    )
  );

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_invoice(uuid, uuid, text, boolean, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_invoice(uuid, uuid, text, boolean, uuid) TO authenticated, service_role, postgres;

-- 7F. Atomically Set Default Invoice Theme (owner or admin only)
CREATE OR REPLACE FUNCTION public.set_default_invoice_theme(
  p_business_id uuid,
  p_theme_id    uuid
)
  RETURNS public.invoice_themes
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  v_theme  public.invoice_themes;
  v_result public.invoice_themes;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_business_id IS NULL OR p_theme_id IS NULL THEN
    RAISE EXCEPTION 'business_id and theme_id are required' USING ERRCODE = '22023';
  END IF;

  IF NOT public.has_business_role(p_business_id, ARRAY['owner', 'admin']) THEN
    RAISE EXCEPTION 'Owner or admin privileges required to set default invoice theme'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_theme
  FROM public.invoice_themes
  WHERE id = p_theme_id
    AND business_id = p_business_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invoice theme not found in this business' USING ERRCODE = 'P0002';
  END IF;

  PERFORM set_config('app.theme_default_rpc_active', 'true', true);

  UPDATE public.invoice_themes
  SET is_default = false
  WHERE business_id = p_business_id
    AND is_default = true
    AND id <> p_theme_id;

  UPDATE public.invoice_themes
  SET is_default = true
  WHERE id = p_theme_id
    AND business_id = p_business_id
  RETURNING * INTO v_result;

  PERFORM set_config('app.theme_default_rpc_active', 'false', true);

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.set_default_invoice_theme(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_default_invoice_theme(uuid, uuid) TO authenticated, service_role, postgres;
