-- =============================================================================
-- Migration 000200: Product Catalog & Inventory Engine
-- Target Engine: PostgreSQL 17 on Hosted Supabase
-- Tables:
--   1. public.product_categories
--   2. public.products
--   3. public.inventory_balances   (numeric(12,3) quantities)
--   4. public.inventory_movements  (numeric(12,3) quantities, append-only ledger)
-- Triggers & RPCs:
--   - public.protect_product_category_immutable_fields()
--   - public.assign_product_sku()
--   - public.protect_product_immutable_fields()
--   - public.auto_init_inventory_balance()
--   - public.prevent_inventory_movement_mutation()
--   - public.record_inventory_movement(uuid, uuid, text, numeric, text, uuid)
--   - public.update_low_stock_threshold(uuid, uuid, numeric)
--   - public.archive_product(uuid, uuid)
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. public.product_categories
-- ---------------------------------------------------------------------------

CREATE TABLE public.product_categories (
  id          uuid        NOT NULL DEFAULT gen_random_uuid(),
  business_id uuid        NOT NULL,
  name        text        NOT NULL,
  description text,
  is_active   boolean     NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT product_categories_pkey PRIMARY KEY (id),
  CONSTRAINT product_categories_biz_id_key UNIQUE (business_id, id),
  CONSTRAINT product_categories_business_fkey
    FOREIGN KEY (business_id) REFERENCES public.businesses(id) ON DELETE CASCADE,
  CONSTRAINT product_categories_name_not_blank_check
    CHECK (btrim(name) <> '')
);

ALTER TABLE public.product_categories ENABLE ROW LEVEL SECURITY;

CREATE UNIQUE INDEX idx_product_categories_biz_name
  ON public.product_categories (business_id, lower(btrim(name)));

CREATE OR REPLACE FUNCTION public.protect_product_category_immutable_fields()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.business_id IS DISTINCT FROM OLD.business_id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'product_categories identity columns cannot be modified'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_product_category_immutable_fields() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.protect_product_category_immutable_fields() TO postgres, service_role;

DROP TRIGGER IF EXISTS trg_product_categories_10_protect ON public.product_categories;
CREATE TRIGGER trg_product_categories_10_protect
  BEFORE UPDATE ON public.product_categories
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_product_category_immutable_fields();

DROP TRIGGER IF EXISTS trg_product_categories_updated_at ON public.product_categories;
CREATE TRIGGER trg_product_categories_updated_at
  BEFORE UPDATE ON public.product_categories
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE POLICY "Members can view product categories"
  ON public.product_categories
  FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

CREATE POLICY "Staff and above can create product categories"
  ON public.product_categories
  FOR INSERT
  TO authenticated
  WITH CHECK (public.has_business_role(business_id, ARRAY['owner', 'admin', 'staff']));

CREATE POLICY "Staff and above can update product categories"
  ON public.product_categories
  FOR UPDATE
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner', 'admin', 'staff']))
  WITH CHECK (public.has_business_role(business_id, ARRAY['owner', 'admin', 'staff']));

CREATE POLICY "Staff and above can delete product categories"
  ON public.product_categories
  FOR DELETE
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner', 'admin', 'staff']));

REVOKE ALL ON TABLE public.product_categories FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.product_categories TO postgres, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.product_categories TO authenticated;

-- ---------------------------------------------------------------------------
-- 2. public.products
-- ---------------------------------------------------------------------------

CREATE TABLE public.products (
  id             uuid          NOT NULL DEFAULT gen_random_uuid(),
  business_id    uuid          NOT NULL,
  category_id    uuid,
  sku            text          NOT NULL,
  name           text          NOT NULL,
  description    text,
  stock_unit     text          NOT NULL DEFAULT 'pcs',
  price          numeric(12,2),
  purchase_price numeric(12,2),
  image_url      text,
  is_active      boolean       NOT NULL DEFAULT true,
  archived_at    timestamptz,
  archived_by    uuid,
  created_at     timestamptz   NOT NULL DEFAULT now(),
  updated_at     timestamptz   NOT NULL DEFAULT now(),

  CONSTRAINT products_pkey PRIMARY KEY (id),
  CONSTRAINT products_biz_id_key UNIQUE (business_id, id),
  CONSTRAINT products_biz_sku_key UNIQUE (business_id, sku),
  CONSTRAINT products_business_fkey
    FOREIGN KEY (business_id) REFERENCES public.businesses(id) ON DELETE RESTRICT,
  CONSTRAINT products_biz_category_fkey
    FOREIGN KEY (business_id, category_id) REFERENCES public.product_categories(business_id, id) ON DELETE SET NULL (category_id),
  CONSTRAINT products_archived_by_fkey
    FOREIGN KEY (archived_by) REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT products_not_blank_check
    CHECK (btrim(sku) <> '' AND btrim(name) <> '' AND btrim(stock_unit) <> ''),
  CONSTRAINT products_price_non_negative_check
    CHECK (price IS NULL OR price >= 0),
  CONSTRAINT products_purchase_price_non_negative_check
    CHECK (purchase_price IS NULL OR purchase_price >= 0),
  CONSTRAINT products_archived_inactive_check
    CHECK (archived_at IS NULL OR is_active = false),
  CONSTRAINT products_archived_by_consistency_check
    CHECK (archived_at IS NOT NULL OR archived_by IS NULL)
);

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

CREATE UNIQUE INDEX idx_products_biz_sku_ci
  ON public.products (business_id, lower(btrim(sku)));

CREATE INDEX idx_products_biz_active
  ON public.products (business_id, created_at DESC)
  WHERE archived_at IS NULL;

CREATE INDEX idx_products_biz_category
  ON public.products (business_id, category_id)
  WHERE category_id IS NOT NULL;

CREATE INDEX idx_products_archived_by
  ON public.products (archived_by);

-- Trigger: trim sku & stock_unit, and auto-generate per-business SKU on INSERT when blank
CREATE OR REPLACE FUNCTION public.assign_product_sku()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  v_seq    bigint;
  v_prefix text;
  v_sku    text;
BEGIN
  IF NEW.stock_unit IS NULL OR btrim(NEW.stock_unit) = '' THEN
    NEW.stock_unit := 'pcs';
  ELSE
    NEW.stock_unit := btrim(NEW.stock_unit);
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.sku IS NULL OR btrim(NEW.sku) = '' THEN
      RAISE EXCEPTION 'Product SKU cannot be empty' USING ERRCODE = '22023';
    END IF;
    NEW.sku := btrim(NEW.sku);
    RETURN NEW;
  END IF;

  -- TG_OP = 'INSERT'
  IF NEW.sku IS NOT NULL AND btrim(NEW.sku) <> '' THEN
    NEW.sku := btrim(NEW.sku);
    RETURN NEW;
  END IF;

  INSERT INTO public.sku_sequences (business_id, last_number)
  VALUES (NEW.business_id, 0)
  ON CONFLICT (business_id) DO NOTHING;

  SELECT last_number
  INTO v_seq
  FROM public.sku_sequences
  WHERE business_id = NEW.business_id
  FOR UPDATE;

  SELECT COALESCE(NULLIF(btrim(sku_prefix), ''), 'SKU-')
  INTO v_prefix
  FROM public.business_settings
  WHERE business_id = NEW.business_id;

  v_prefix := COALESCE(v_prefix, 'SKU-');

  LOOP
    v_seq := v_seq + 1;
    v_sku := v_prefix || lpad(v_seq::text, GREATEST(4, length(v_seq::text)), '0');

    EXIT WHEN NOT EXISTS (
      SELECT 1
      FROM public.products
      WHERE business_id = NEW.business_id
        AND lower(btrim(sku)) = lower(btrim(v_sku))
    );
  END LOOP;

  UPDATE public.sku_sequences
  SET last_number = v_seq
  WHERE business_id = NEW.business_id;

  NEW.sku := v_sku;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.assign_product_sku() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assign_product_sku() TO postgres, service_role;

-- Trigger: protect immutable/archival product fields from direct client tampering
CREATE OR REPLACE FUNCTION public.protect_product_immutable_fields()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.archived_at IS NOT NULL
       OR NEW.archived_by IS NOT NULL
       OR NEW.is_active IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'New products must be active and unarchived' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.business_id IS DISTINCT FROM OLD.business_id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'products identity columns cannot be modified' USING ERRCODE = '42501';
  END IF;

  IF current_setting('app.product_archive_rpc_active', true) IS DISTINCT FROM 'true' THEN
    IF NEW.archived_at IS DISTINCT FROM OLD.archived_at
       OR NEW.archived_by IS DISTINCT FROM OLD.archived_by
       OR NEW.is_active IS DISTINCT FROM OLD.is_active THEN
      RAISE EXCEPTION 'Product archival status must be updated via archive_product()'
        USING ERRCODE = '42501';
    END IF;

    IF OLD.archived_at IS NOT NULL THEN
      -- Allow Postgres 17 ON DELETE SET NULL (category_id) when category is deleted
      IF NEW.category_id IS NULL
         AND OLD.category_id IS NOT NULL
         AND NEW.sku IS NOT DISTINCT FROM OLD.sku
         AND NEW.name IS NOT DISTINCT FROM OLD.name
         AND NEW.description IS NOT DISTINCT FROM OLD.description
         AND NEW.stock_unit IS NOT DISTINCT FROM OLD.stock_unit
         AND NEW.price IS NOT DISTINCT FROM OLD.price
         AND NEW.purchase_price IS NOT DISTINCT FROM OLD.purchase_price
         AND NEW.image_url IS NOT DISTINCT FROM OLD.image_url THEN
        RETURN NEW;
      END IF;

      RAISE EXCEPTION 'Archived products cannot be modified' USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_product_immutable_fields() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.protect_product_immutable_fields() TO postgres, service_role;

DROP TRIGGER IF EXISTS trg_products_10_assign_sku ON public.products;
CREATE TRIGGER trg_products_10_assign_sku
  BEFORE INSERT OR UPDATE ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION public.assign_product_sku();

DROP TRIGGER IF EXISTS trg_products_20_protect_immutable ON public.products;
CREATE TRIGGER trg_products_20_protect_immutable
  BEFORE INSERT OR UPDATE ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_product_immutable_fields();

DROP TRIGGER IF EXISTS trg_products_updated_at ON public.products;
CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE POLICY "Members can view products"
  ON public.products
  FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

CREATE POLICY "Staff and above can create products"
  ON public.products
  FOR INSERT
  TO authenticated
  WITH CHECK (public.has_business_role(business_id, ARRAY['owner', 'admin', 'staff']));

CREATE POLICY "Staff and above can update products"
  ON public.products
  FOR UPDATE
  TO authenticated
  USING (public.has_business_role(business_id, ARRAY['owner', 'admin', 'staff']))
  WITH CHECK (public.has_business_role(business_id, ARRAY['owner', 'admin', 'staff']));

REVOKE ALL ON TABLE public.products FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.products TO postgres, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.products TO authenticated;

-- ---------------------------------------------------------------------------
-- 3. public.inventory_balances (1:1 per product, numeric(12,3) quantities)
-- ---------------------------------------------------------------------------

CREATE TABLE public.inventory_balances (
  id                  uuid          NOT NULL DEFAULT gen_random_uuid(),
  business_id         uuid          NOT NULL,
  product_id          uuid          NOT NULL,
  quantity            numeric(12,3) NOT NULL DEFAULT 0,
  low_stock_threshold numeric(12,3) NOT NULL DEFAULT 0,
  created_at          timestamptz   NOT NULL DEFAULT now(),
  updated_at          timestamptz   NOT NULL DEFAULT now(),

  CONSTRAINT inventory_balances_pkey PRIMARY KEY (id),
  CONSTRAINT inventory_balances_product_id_key UNIQUE (product_id),
  CONSTRAINT inventory_balances_biz_product_key UNIQUE (business_id, product_id),
  CONSTRAINT inventory_balances_business_fkey
    FOREIGN KEY (business_id) REFERENCES public.businesses(id) ON DELETE RESTRICT,
  CONSTRAINT inventory_balances_biz_product_fkey
    FOREIGN KEY (business_id, product_id) REFERENCES public.products(business_id, id) ON DELETE RESTRICT,
  CONSTRAINT inventory_balances_quantity_non_negative_check
    CHECK (quantity >= 0),
  CONSTRAINT inventory_balances_threshold_non_negative_check
    CHECK (low_stock_threshold >= 0)
);

ALTER TABLE public.inventory_balances ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_inventory_balances_biz_low_stock
  ON public.inventory_balances (business_id, quantity, low_stock_threshold)
  WHERE quantity <= low_stock_threshold;

DROP TRIGGER IF EXISTS trg_inventory_balances_updated_at ON public.inventory_balances;
CREATE TRIGGER trg_inventory_balances_updated_at
  BEFORE UPDATE ON public.inventory_balances
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Auto-create zero-stock balance row on product creation
CREATE OR REPLACE FUNCTION public.auto_init_inventory_balance()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $$
BEGIN
  INSERT INTO public.inventory_balances (business_id, product_id, quantity)
  VALUES (NEW.business_id, NEW.id, 0)
  ON CONFLICT (product_id) DO NOTHING;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.auto_init_inventory_balance() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auto_init_inventory_balance() TO postgres, service_role;

DROP TRIGGER IF EXISTS trg_products_init_balance ON public.products;
CREATE TRIGGER trg_products_init_balance
  AFTER INSERT ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION public.auto_init_inventory_balance();

CREATE POLICY "Members can view inventory balances"
  ON public.inventory_balances
  FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

REVOKE ALL ON TABLE public.inventory_balances FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.inventory_balances TO postgres, service_role;
GRANT SELECT ON TABLE public.inventory_balances TO authenticated;

-- ---------------------------------------------------------------------------
-- 4. public.inventory_movements (Append-only stock ledger, numeric(12,3))
-- ---------------------------------------------------------------------------

CREATE TABLE public.inventory_movements (
  id                    uuid          NOT NULL DEFAULT gen_random_uuid(),
  business_id           uuid          NOT NULL,
  product_id            uuid          NOT NULL,
  product_name_snapshot text          NOT NULL,
  movement_type         text          NOT NULL,
  quantity_delta        numeric(12,3) NOT NULL,
  quantity_before       numeric(12,3) NOT NULL,
  quantity_after        numeric(12,3) NOT NULL,
  reason                text          NOT NULL,
  client_request_id     uuid          NOT NULL,
  created_by            uuid          NOT NULL,
  created_at            timestamptz   NOT NULL DEFAULT now(),

  CONSTRAINT inventory_movements_pkey PRIMARY KEY (id),
  CONSTRAINT inventory_movements_biz_id_key UNIQUE (business_id, id),
  CONSTRAINT inventory_movements_biz_req_key UNIQUE (business_id, client_request_id),
  CONSTRAINT inventory_movements_business_fkey
    FOREIGN KEY (business_id) REFERENCES public.businesses(id) ON DELETE RESTRICT,
  CONSTRAINT inventory_movements_biz_product_fkey
    FOREIGN KEY (business_id, product_id) REFERENCES public.products(business_id, id) ON DELETE RESTRICT,
  CONSTRAINT inventory_movements_created_by_fkey
    FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE RESTRICT,
  CONSTRAINT inventory_movements_text_not_blank_check
    CHECK (btrim(product_name_snapshot) <> '' AND btrim(reason) <> ''),
  CONSTRAINT inventory_movements_type_check
    CHECK (movement_type IN ('stock_in', 'adjustment', 'invoice_sale', 'invoice_cancellation')),
  CONSTRAINT inventory_movements_delta_nonzero_check
    CHECK (quantity_delta <> 0),
  CONSTRAINT inventory_movements_stock_in_positive_check
    CHECK (movement_type <> 'stock_in' OR quantity_delta > 0),
  CONSTRAINT inventory_movements_invoice_sale_negative_check
    CHECK (movement_type <> 'invoice_sale' OR quantity_delta < 0),
  CONSTRAINT inventory_movements_invoice_cancel_positive_check
    CHECK (movement_type <> 'invoice_cancellation' OR quantity_delta > 0),
  CONSTRAINT inventory_movements_quantities_non_negative_check
    CHECK (quantity_before >= 0 AND quantity_after >= 0),
  CONSTRAINT inventory_movements_balance_math_check
    CHECK (quantity_after = quantity_before + quantity_delta)
);

ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_inventory_movements_biz_created
  ON public.inventory_movements (business_id, created_at DESC);

CREATE INDEX idx_inventory_movements_biz_product_created
  ON public.inventory_movements (business_id, product_id, created_at DESC);

CREATE INDEX idx_inventory_movements_created_by
  ON public.inventory_movements (created_by);

CREATE OR REPLACE FUNCTION public.prevent_inventory_movement_mutation()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $$
BEGIN
  RAISE EXCEPTION 'inventory_movements is append-only and cannot be modified or deleted'
    USING ERRCODE = '42501';
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_inventory_movement_mutation() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prevent_inventory_movement_mutation() TO postgres, service_role;

DROP TRIGGER IF EXISTS trg_inventory_movements_immutable ON public.inventory_movements;
CREATE TRIGGER trg_inventory_movements_immutable
  BEFORE UPDATE OR DELETE ON public.inventory_movements
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_inventory_movement_mutation();

CREATE POLICY "Members can view inventory movements"
  ON public.inventory_movements
  FOR SELECT
  TO authenticated
  USING (public.is_business_member(business_id));

REVOKE ALL ON TABLE public.inventory_movements FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.inventory_movements TO postgres, service_role;
GRANT SELECT ON TABLE public.inventory_movements TO authenticated;

-- ---------------------------------------------------------------------------
-- 5. Inventory RPCs (SECURITY DEFINER)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.record_inventory_movement(
  p_business_id       uuid,
  p_product_id        uuid,
  p_movement_type     text,
  p_quantity_delta    numeric,
  p_reason            text,
  p_client_request_id uuid
)
  RETURNS public.inventory_movements
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  v_user_id        uuid;
  v_in_invoice_rpc boolean;
  v_clean_delta    numeric(12,3);
  v_clean_reason   text;
  v_existing       public.inventory_movements;
  v_product        record;
  v_balance        record;
  v_quantity_after numeric(12,3);
  v_movement       public.inventory_movements;
BEGIN
  -- 1. Authenticate & authorize business membership/role FIRST
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_business_id IS NULL THEN
    RAISE EXCEPTION 'business_id is required' USING ERRCODE = '22023';
  END IF;

  IF NOT public.has_business_role(p_business_id, ARRAY['owner', 'admin', 'staff']) THEN
    RAISE EXCEPTION 'Workspace staff or higher privileges required' USING ERRCODE = '42501';
  END IF;

  v_in_invoice_rpc := (current_setting('app.invoice_rpc_active', true) = 'true');

  -- 2. Validate inputs
  IF p_product_id IS NULL THEN
    RAISE EXCEPTION 'product_id is required' USING ERRCODE = '22023';
  END IF;

  IF p_client_request_id IS NULL THEN
    RAISE EXCEPTION 'client_request_id is required' USING ERRCODE = '22023';
  END IF;

  IF p_movement_type IS NULL
     OR p_movement_type NOT IN ('stock_in', 'adjustment', 'invoice_sale', 'invoice_cancellation') THEN
    RAISE EXCEPTION 'Invalid movement_type: %', p_movement_type USING ERRCODE = '22023';
  END IF;

  IF p_movement_type IN ('invoice_sale', 'invoice_cancellation') AND NOT v_in_invoice_rpc THEN
    RAISE EXCEPTION 'Invoice stock movements must be recorded through invoice workflows'
      USING ERRCODE = '42501';
  END IF;

  IF p_quantity_delta IS NULL THEN
    RAISE EXCEPTION 'quantity_delta is required' USING ERRCODE = '22023';
  END IF;

  IF p_quantity_delta <> ROUND(p_quantity_delta, 3) THEN
    RAISE EXCEPTION 'quantity_delta supports at most 3 decimal places' USING ERRCODE = '22023';
  END IF;

  v_clean_delta := p_quantity_delta::numeric(12,3);
  IF v_clean_delta = 0 THEN
    RAISE EXCEPTION 'quantity_delta must be non-zero' USING ERRCODE = '22023';
  END IF;

  IF p_movement_type = 'stock_in' AND v_clean_delta <= 0 THEN
    RAISE EXCEPTION 'stock_in quantity_delta must be positive' USING ERRCODE = '22023';
  END IF;

  IF p_movement_type = 'invoice_sale' AND v_clean_delta >= 0 THEN
    RAISE EXCEPTION 'invoice_sale quantity_delta must be negative' USING ERRCODE = '22023';
  END IF;

  IF p_movement_type = 'invoice_cancellation' AND v_clean_delta <= 0 THEN
    RAISE EXCEPTION 'invoice_cancellation quantity_delta must be positive' USING ERRCODE = '22023';
  END IF;

  v_clean_reason := NULLIF(btrim(COALESCE(p_reason, '')), '');
  IF v_clean_reason IS NULL THEN
    RAISE EXCEPTION 'A non-empty reason is required for all stock movements' USING ERRCODE = '22023';
  END IF;

  -- 3. Serialize concurrent requests sharing the same tenant client_request_id
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_business_id::text || ':' || p_client_request_id::text, 0)
  );

  -- 4. Business-scoped idempotency check
  SELECT *
  INTO v_existing
  FROM public.inventory_movements
  WHERE business_id = p_business_id
    AND client_request_id = p_client_request_id;

  IF FOUND THEN
    IF v_existing.product_id IS DISTINCT FROM p_product_id
       OR v_existing.movement_type IS DISTINCT FROM p_movement_type
       OR v_existing.quantity_delta IS DISTINCT FROM v_clean_delta
       OR v_existing.reason IS DISTINCT FROM v_clean_reason THEN
      RAISE EXCEPTION 'Idempotency conflict: client_request_id % was already used for a different inventory movement',
        p_client_request_id
        USING ERRCODE = '23505';
    END IF;

    RETURN v_existing;
  END IF;

  -- 5. Lock & verify product belongs to p_business_id and is active/unarchived
  SELECT id, name, is_active, archived_at
  INTO v_product
  FROM public.products
  WHERE id = p_product_id
    AND business_id = p_business_id
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product not found in this business: %', p_product_id USING ERRCODE = 'P0002';
  END IF;

  IF (v_product.archived_at IS NOT NULL OR NOT v_product.is_active)
     AND NOT (p_movement_type = 'invoice_cancellation' AND v_in_invoice_rpc) THEN
    RAISE EXCEPTION 'Cannot record stock movement for inactive or archived product: %', v_product.name
      USING ERRCODE = '22023';
  END IF;

  -- 6. Defensive upsert + lock inventory_balances row FOR UPDATE
  INSERT INTO public.inventory_balances (business_id, product_id, quantity)
  VALUES (p_business_id, p_product_id, 0)
  ON CONFLICT (product_id) DO NOTHING;

  SELECT id, quantity
  INTO v_balance
  FROM public.inventory_balances
  WHERE business_id = p_business_id
    AND product_id = p_product_id
  FOR UPDATE;

  -- 7. Compute new balance & prevent negative stock
  v_quantity_after := v_balance.quantity + v_clean_delta;
  IF v_quantity_after < 0 THEN
    RAISE EXCEPTION 'Insufficient stock for %: current balance is %, requested delta is %',
      v_product.name, v_balance.quantity, v_clean_delta
      USING ERRCODE = '22003';
  END IF;

  -- 8. Update balance and append immutable movement ledger row atomically
  UPDATE public.inventory_balances
  SET quantity = v_quantity_after
  WHERE id = v_balance.id;

  INSERT INTO public.inventory_movements (
    business_id,
    product_id,
    product_name_snapshot,
    movement_type,
    quantity_delta,
    quantity_before,
    quantity_after,
    reason,
    client_request_id,
    created_by
  )
  VALUES (
    p_business_id,
    p_product_id,
    v_product.name,
    p_movement_type,
    v_clean_delta,
    v_balance.quantity,
    v_quantity_after,
    v_clean_reason,
    p_client_request_id,
    v_user_id
  )
  RETURNING * INTO v_movement;

  RETURN v_movement;
END;
$$;

REVOKE ALL ON FUNCTION public.record_inventory_movement(uuid, uuid, text, numeric, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_inventory_movement(uuid, uuid, text, numeric, text, uuid) TO authenticated, service_role, postgres;

-- Owner/Admin-only low-stock threshold update
CREATE OR REPLACE FUNCTION public.update_low_stock_threshold(
  p_business_id         uuid,
  p_product_id          uuid,
  p_low_stock_threshold numeric
)
  RETURNS public.inventory_balances
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  v_user_id uuid;
  v_product record;
  v_balance public.inventory_balances;
  v_clean   numeric(12,3);
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_business_id IS NULL OR p_product_id IS NULL THEN
    RAISE EXCEPTION 'business_id and product_id are required' USING ERRCODE = '22023';
  END IF;

  IF NOT public.has_business_role(p_business_id, ARRAY['owner', 'admin']) THEN
    RAISE EXCEPTION 'Owner or admin privileges required to update low-stock thresholds'
      USING ERRCODE = '42501';
  END IF;

  IF p_low_stock_threshold IS NULL OR p_low_stock_threshold < 0 THEN
    RAISE EXCEPTION 'low_stock_threshold must be 0 or greater' USING ERRCODE = '22023';
  END IF;

  IF p_low_stock_threshold <> ROUND(p_low_stock_threshold, 3) THEN
    RAISE EXCEPTION 'low_stock_threshold supports at most 3 decimal places' USING ERRCODE = '22023';
  END IF;

  v_clean := p_low_stock_threshold::numeric(12,3);

  SELECT id, name, is_active, archived_at
  INTO v_product
  FROM public.products
  WHERE id = p_product_id
    AND business_id = p_business_id
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product not found in this business: %', p_product_id USING ERRCODE = 'P0002';
  END IF;

  IF v_product.archived_at IS NOT NULL OR NOT v_product.is_active THEN
    RAISE EXCEPTION 'Cannot update threshold for archived or inactive product: %', v_product.name
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.inventory_balances (business_id, product_id, quantity, low_stock_threshold)
  VALUES (p_business_id, p_product_id, 0, v_clean)
  ON CONFLICT (product_id) DO UPDATE
    SET low_stock_threshold = EXCLUDED.low_stock_threshold
  RETURNING * INTO v_balance;

  RETURN v_balance;
END;
$$;

REVOKE ALL ON FUNCTION public.update_low_stock_threshold(uuid, uuid, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_low_stock_threshold(uuid, uuid, numeric) TO authenticated, service_role, postgres;

-- Owner/Admin-only product archival
CREATE OR REPLACE FUNCTION public.archive_product(
  p_business_id uuid,
  p_product_id  uuid
)
  RETURNS public.products
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  v_user_id uuid;
  v_product public.products;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_business_id IS NULL OR p_product_id IS NULL THEN
    RAISE EXCEPTION 'business_id and product_id are required' USING ERRCODE = '22023';
  END IF;

  IF NOT public.has_business_role(p_business_id, ARRAY['owner', 'admin']) THEN
    RAISE EXCEPTION 'Owner or admin privileges required to archive products'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_product
  FROM public.products
  WHERE id = p_product_id
    AND business_id = p_business_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product not found in this business: %', p_product_id USING ERRCODE = 'P0002';
  END IF;

  PERFORM set_config('app.product_archive_rpc_active', 'true', true);

  UPDATE public.products
  SET
    archived_at = COALESCE(archived_at, now()),
    archived_by = COALESCE(archived_by, v_user_id),
    is_active   = false
  WHERE id = p_product_id
    AND business_id = p_business_id
  RETURNING * INTO v_product;

  PERFORM set_config('app.product_archive_rpc_active', 'false', true);

  RETURN v_product;
END;
$$;

REVOKE ALL ON FUNCTION public.archive_product(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.archive_product(uuid, uuid) TO authenticated, service_role, postgres;
