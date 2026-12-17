# Talley Shelf — Database Architecture Specification (Part 1.3)

> **Status:** Proposed for Review (Phase 1 — Part 1.3, Revised after 3-Way Specialist Review)  
> **Target Engine:** PostgreSQL 17 on Hosted Supabase (`supabase/config.jsonc`: `major_version: 17`)  
> **Security Model:** Multi-business (`business_id`) tenant isolation via Row Level Security (RLS), composite foreign keys, hardened `SECURITY DEFINER` RPCs, and immutable financial/stock ledgers.  
> **Blueprint Reference:** Adapted from `reference/` patterns; zero Shivaay-specific entities, hardcoded prefixes, or single-tenant global admin assumptions are carried over.

---

## 1. Prototype Scope Evaluation (15 Candidate Tables)

Every candidate table was evaluated against the Phase 1–3 prototype requirements (Multi-Business Auth & Workspaces -> Inventory Engine -> Standalone Invoicing & Design Studio):

| # | Table | Classification | Rationale |
|---|---|---|---|
| 1 | `user_profiles` | **Essential (Phase 1.4 / 1.5)** | Mirrors `auth.users` 1:1 via signup trigger; stores display name, email, avatar, and `default_business_id` without holding global admin roles. |
| 2 | `businesses` | **Essential (Phase 1.4 / 1.5)** | Core tenant root (`business_id`) holding legal identity, address, tax IDs, bank/UPI details, and active status. |
| 3 | `business_memberships` | **Essential (Phase 1.4 / 1.5)** | Enables user-to-business N:M mapping, role authorization (`owner`, `admin`, `staff`), and RLS tenant isolation. |
| 4 | `business_settings` | **Essential (Phase 1.4 / 1.5)** | Separates mutable operational config (SKU prefix, invoice prefix, FY type, currency, tax toggle/rate, default terms) from legal identity (`businesses`) and seeds cleanly at workspace creation. |
| 5 | `product_categories` | **Essential for Phase 2 (Low-cost; include in 1.4)** | Lightweight per-business taxonomy (`products.category_id`, nullable). Including it in 1.4 avoids altering `products` later; can remain optional in UI if unused. |
| 6 | `products` | **Essential (Phase 1.4 / Phase 2)** | Business-scoped product master with per-business SKU, stock unit, selling/purchase price, and soft-archive metadata. |
| 7 | `inventory_balances` | **Essential (Phase 1.4 / Phase 2)** | 1:1 mutable current-stock projection per product (`quantity >= 0`, `low_stock_threshold >= 0`) so catalog reads never sum the ledger. |
| 8 | `inventory_movements` | **Essential (Phase 1.4 / Phase 2)** | Append-only stock ledger recording `stock_in`, `adjustment`, `invoice_sale`, and `invoice_cancellation` with before/after snapshots and idempotency. |
| 9 | `customers` | **Essential (Phase 1.4 / Phase 3)** | Business-scoped billing contact directory supporting saved autofill customers while allowing walk-in invoices (`customer_id IS NULL`). |
| 10 | `invoice_themes` | **Essential (Phase 1.4 / Phase 3)** | Stores default/custom A4 Design Studio templates per business; one default theme is seeded on workspace creation for `issue_invoice` snapshots. *(If Design Studio UI is trimmed, keep table + 1 default seeded theme.)* |
| 11 | `invoice_sequences` | **Essential (Phase 1.4 / Phase 3)** | Per-business, per-financial-year atomic counter (`FOR UPDATE`) preventing duplicate invoice numbers under concurrent issuance. |
| 12 | `invoices` | **Essential (Phase 1.4 / Phase 3)** | Core billing document (`draft` -> `issued` -> `cancelled`) with frozen `business_snapshot` & `theme_snapshot`, payment totals, and idempotency keys. |
| 13 | `invoice_items` | **Essential (Phase 1.4 / Phase 3)** | Line items with `master_unit_price` vs `unit_price` override, discounts, and foreign keys linking to `issue_movement_id` / `restore_movement_id`. |
| 14 | `invoice_payments` | **Essential (Phase 1.4 / Phase 3)** | Append-only partial/multi-installment payment ledger with overpayment prevention and `client_request_id` idempotency. |
| 15 | `invoice_audit_logs` | **Essential (Phase 1.4 / Phase 3)** | Append-only lifecycle audit trail (`draft_created`, `draft_updated`, `issued`, `payment_recorded`, `cancelled`) with scoped draft-delete cleanup. |
| +1 | `sku_sequences` *(Recommended)* | **Recommended Helper Table** | Isolates per-business SKU counter row locks (`business_id PK, last_number`) from `business_settings` so editing settings never blocks product creation. |

### Deferred Beyond Prototype (Out of Scope for Phase 1–3)

- **Multi-warehouse / bin-location inventory (`warehouses`, `stock_transfers`):** Prototype assumes single-location stock per business (`UNIQUE (product_id)` on `inventory_balances`).
- **Credit notes / partial invoice returns (`credit_notes`, `credit_note_items`):** Prototype supports full invoice cancellation with full stock restoration (`cancel_invoice`).
- **Email invitation token flow (`business_invitations`):** Prototype schema supports `business_memberships.status IN ('active', 'invited', 'suspended')`; tokenized email-invite acceptance UI can be added later without breaking schema.
- **Suppliers, Purchase Orders & Lot/FIFO Costing (`suppliers`, `purchase_orders`, `inventory_lots`):** Prototype tracks current `purchase_price` on `products` for valuation KPIs.
- **E-Invoicing / IRN & Automated Tax Filings:** Handled as future extensions to `issue_invoice`.

---

## 2. Entity-Relationship Diagram

```mermaid
erDiagram
    AUTH_USERS ||--|| USER_PROFILES : "1:1 profile"
    AUTH_USERS ||--o{ BUSINESS_MEMBERSHIPS : "joins"
    BUSINESSES ||--o{ BUSINESS_MEMBERSHIPS : "has members"
    BUSINESSES ||--|| BUSINESS_SETTINGS : "1:1 settings"
    BUSINESSES ||--|| SKU_SEQUENCES : "1:1 sku counter"
    BUSINESSES ||--o{ USER_PROFILES : "optional default_business_id"

    BUSINESSES ||--o{ PRODUCT_CATEGORIES : "owns"
    BUSINESSES ||--o{ PRODUCTS : "owns"
    PRODUCT_CATEGORIES ||--o{ PRODUCTS : "categorizes (nullable)"
    PRODUCTS ||--|| INVENTORY_BALANCES : "1:1 balance"
    PRODUCTS ||--o{ INVENTORY_MOVEMENTS : "1:N ledger"

    BUSINESSES ||--o{ CUSTOMERS : "owns"
    BUSINESSES ||--o{ INVOICE_THEMES : "owns"
    BUSINESSES ||--o{ INVOICE_SEQUENCES : "1:N per FY"
    BUSINESSES ||--o{ INVOICES : "owns"

    CUSTOMERS ||--o{ INVOICES : "billed to (nullable)"
    INVOICE_THEMES ||--o{ INVOICES : "styled by (nullable)"
    INVOICES ||--o{ INVOICE_ITEMS : "1:N lines"
    PRODUCTS ||--o{ INVOICE_ITEMS : "referenced by"
    INVENTORY_MOVEMENTS ||--o| INVOICE_ITEMS : "issue_movement_id"
    INVENTORY_MOVEMENTS ||--o| INVOICE_ITEMS : "restore_movement_id"
    INVOICES ||--o{ INVOICE_PAYMENTS : "1:N payments"
    INVOICES ||--o{ INVOICE_AUDIT_LOGS : "1:N audit trail"
```

---

## 3. Table-by-Table Schema Specification

### Conventions Applied Across All Tables

- **Primary Keys:** `id uuid NOT NULL DEFAULT gen_random_uuid()` (except `user_profiles.id` = `auth.users.id`, and `sku_sequences` keyed on `business_id`).
- **Tenant Anchor & Composite FKs (Anti-IDOR):** Every business-owned table carries `business_id uuid NOT NULL` and exposes `UNIQUE (business_id, id)` wherever child tables reference it, allowing composite foreign keys `(business_id, <child_fk>)` that make cross-tenant row linking impossible at the database engine level.
- **Postgres 17 Nullable Composite FKs:** Nullable tenant-scoped references (`invoices.customer_id`, `invoices.theme_id`, `products.category_id`) use `ON DELETE SET NULL (<fk_col>)` so deleting a nullable parent sets **only** the nullable column to `NULL` without touching `business_id` (`NOT NULL`).
- **Timestamps & Trigger Ordering:** All timestamps use `timestamptz NOT NULL DEFAULT now()`. Mutable tables attach a `BEFORE UPDATE` `set_updated_at()` trigger named `trg_<table>_updated_at`, while immutability triggers (such as `trg_invoices_immutability`) sort alphabetically before `'u'` (`'i' < 'u'`) and allow `ON DELETE SET NULL` updates cleanly.

---

### 3.1 Identity, Workspaces & Settings

#### `public.user_profiles`
- **Ownership:** User-owned (`id = auth.users.id`). Auto-created by `AFTER INSERT ON auth.users` (`handle_new_user()` `SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'`).
- **Columns:**
  - `id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`
  - `email text NOT NULL`
  - `full_name text NOT NULL DEFAULT ''`
  - `avatar_url text`
  - `default_business_id uuid` *(FK added after `businesses`: `REFERENCES public.businesses(id) ON DELETE SET NULL`)*
  - `created_at timestamptz NOT NULL DEFAULT now()`
  - `updated_at timestamptz NOT NULL DEFAULT now()`
- **Constraints & Indexes:**
  - `CHECK (btrim(email) <> '')`
  - `idx_user_profiles_default_business_id` on `(default_business_id)`
- **Protection:** Direct `UPDATE` is restricted (via column-level `GRANT` / `BEFORE UPDATE` trigger) to `full_name` and `avatar_url`; `email` is immutable from client writes, and `default_business_id` is updated only via `set_default_business(p_business_id)` RPC (validating `is_business_member(p_business_id)` and cleared to `NULL` if a user is removed/suspended from that workspace).

#### `public.businesses`
- **Ownership:** Tenant root entity. Created atomically via `create_business_workspace(...)` RPC.
- **Columns:**
  - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
  - `name text NOT NULL`
  - `slug text NOT NULL`
  - `legal_name text NOT NULL`
  - `tagline text`
  - `address_line1 text`
  - `address_line2 text`
  - `city text`
  - `state text`
  - `postal_code text`
  - `country text NOT NULL DEFAULT 'India'`
  - `phone text`
  - `email text`
  - `website text`
  - `tax_id text` *(e.g. GSTIN / VAT / EIN)*
  - `pan text`
  - `state_code text`
  - `bank_name text`
  - `bank_account_name text`
  - `bank_account_number text`
  - `bank_routing_code text` *(IFSC / Routing / Swift)*
  - `upi_id text`
  - `is_active boolean NOT NULL DEFAULT true`
  - `created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT`
  - `created_at timestamptz NOT NULL DEFAULT now()`
  - `updated_at timestamptz NOT NULL DEFAULT now()`
- **Constraints & Indexes:**
  - `UNIQUE (slug)` + `CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$')`
  - `CHECK (btrim(name) <> '' AND btrim(legal_name) <> '')`
  - `idx_businesses_created_by` on `(created_by)`
- **Lockout Guard:** `update_business` cannot set `is_active = false`; workspace deactivation/reactivation (if exposed) must be `owner`-only and never lock an `owner` out of reactivating their workspace.

#### `public.business_memberships`
- **Ownership:** Connects `auth.users` to `businesses` with workspace-scoped RBAC.
- **Columns:**
  - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
  - `business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE`
  - `user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT` *(protects last active owner against silent `auth.users` cascade loss; cleanup handled explicitly)*
  - `role text NOT NULL`
  - `status text NOT NULL DEFAULT 'active'`
  - `invited_by uuid REFERENCES auth.users(id) ON DELETE SET NULL`
  - `created_at timestamptz NOT NULL DEFAULT now()`
  - `updated_at timestamptz NOT NULL DEFAULT now()`
- **Constraints & Indexes:**
  - `UNIQUE (business_id, user_id)`
  - `CHECK (role IN ('owner', 'admin', 'staff'))`
  - `CHECK (status IN ('active', 'invited', 'suspended'))`
  - `idx_business_memberships_user_id` on `(user_id)`
  - `idx_business_memberships_user_active` on `(user_id, business_id) WHERE status = 'active'`
  - `idx_business_memberships_business_role` on `(business_id, role) WHERE status = 'active'`
  - `idx_business_memberships_invited_by` on `(invited_by)`
- **Last-Owner Invariant:** A business must always retain at least one active `'owner'`. `manage_business_membership` locks `businesses FOR UPDATE` and rejects deleting, demoting (`'owner'` -> `'admin'`/`'staff'`), or suspending (`'active'` -> `'suspended'`) the sole remaining active `'owner'` (and a `BEFORE UPDATE OR DELETE` trigger enforces this invariant as defense in depth).

#### `public.business_settings`
- **Ownership:** 1:1 with `businesses`. Provisioned automatically inside `create_business_workspace`.
- **Columns:**
  - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
  - `business_id uuid NOT NULL UNIQUE REFERENCES public.businesses(id) ON DELETE CASCADE`
  - `sku_prefix text NOT NULL DEFAULT 'SKU-'`
  - `invoice_prefix text NOT NULL DEFAULT 'INV'`
  - `financial_year_type text NOT NULL DEFAULT 'apr_mar'`
  - `currency_code text NOT NULL DEFAULT 'INR'`
  - `currency_locale text NOT NULL DEFAULT 'en-IN'`
  - `is_tax_registered boolean NOT NULL DEFAULT false`
  - `tax_enabled boolean NOT NULL DEFAULT false`
  - `tax_confirmed_with_accountant boolean NOT NULL DEFAULT false`
  - `tax_label text NOT NULL DEFAULT 'GST'`
  - `default_tax_rate numeric(5,2) NOT NULL DEFAULT 0`
  - `default_terms text`
  - `default_footer text`
  - `created_at timestamptz NOT NULL DEFAULT now()`
  - `updated_at timestamptz NOT NULL DEFAULT now()`
- **Constraints:**
  - `CHECK (btrim(sku_prefix) <> '' AND sku_prefix = btrim(sku_prefix) AND sku_prefix !~ '\s' AND length(sku_prefix) <= 12)`
  - `CHECK (btrim(invoice_prefix) <> '' AND invoice_prefix = btrim(invoice_prefix) AND invoice_prefix !~ '[\s/]' AND length(invoice_prefix) <= 12)`
  - `CHECK (financial_year_type IN ('apr_mar', 'jan_dec'))`
  - `CHECK (currency_code ~ '^[A-Z]{3}$')`
  - `CHECK (default_tax_rate >= 0 AND default_tax_rate <= 100)`
  - **Tax Safeguards (from reference):**
    - `CHECK (is_tax_registered = true OR tax_enabled = false)`
    - `CHECK (tax_confirmed_with_accountant = true OR tax_enabled = false)`
    - *(Cross-table check in `update_business_settings`, `update_business`, and `issue_invoice`: `tax_enabled = true` also requires `btrim(COALESCE(businesses.tax_id, '')) <> ''`; `update_business` locks `business_settings FOR SHARE` and blocks clearing `businesses.tax_id` while `tax_enabled = true`.)*

#### `public.sku_sequences` *(Recommended Counter Table)*
- **Ownership:** 1:1 with `businesses`. Seeded inside `create_business_workspace` and upsert-guarded inside `assign_product_sku`.
- **Columns:**
  - `business_id uuid PRIMARY KEY REFERENCES public.businesses(id) ON DELETE CASCADE`
  - `last_number bigint NOT NULL DEFAULT 0 CHECK (last_number >= 0)`
  - `updated_at timestamptz NOT NULL DEFAULT now()` *(with `trg_sku_sequences_updated_at`)*

---

### 3.2 Product Catalog & Inventory

#### `public.product_categories`
- **Ownership:** Business-scoped.
- **Columns:**
  - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
  - `business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE`
  - `name text NOT NULL`
  - `description text`
  - `is_active boolean NOT NULL DEFAULT true`
  - `created_at timestamptz NOT NULL DEFAULT now()`
  - `updated_at timestamptz NOT NULL DEFAULT now()`
- **Constraints & Indexes:**
  - `UNIQUE (business_id, id)` *(composite FK target)*
  - `UNIQUE INDEX idx_product_categories_biz_name` on `(business_id, lower(btrim(name)))`
  - `CHECK (btrim(name) <> '')`

#### `public.products`
- **Ownership:** Business-scoped.
- **Columns:**
  - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
  - `business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT`
  - `category_id uuid`
  - `sku text NOT NULL`
  - `name text NOT NULL`
  - `description text`
  - `stock_unit text NOT NULL DEFAULT 'pcs'`
  - `price numeric(12,2)` *(nullable selling price)*
  - `purchase_price numeric(12,2)` *(nullable cost price — never coerced to 0)*
  - `image_url text` *(storage object path `<business_id>/...`)*
  - `is_active boolean NOT NULL DEFAULT true`
  - `archived_at timestamptz`
  - `archived_by uuid REFERENCES auth.users(id) ON DELETE SET NULL`
  - `created_at timestamptz NOT NULL DEFAULT now()`
  - `updated_at timestamptz NOT NULL DEFAULT now()`
- **Constraints & Indexes:**
  - `UNIQUE (business_id, id)` *(composite FK target)*
  - `UNIQUE (business_id, sku)`
  - `UNIQUE INDEX idx_products_biz_sku_ci` on `(business_id, lower(btrim(sku)))` *(case-insensitive SKU uniqueness)*
  - Composite FK: `FOREIGN KEY (business_id, category_id) REFERENCES public.product_categories(business_id, id) ON DELETE SET NULL (category_id)`
  - `CHECK (btrim(sku) <> '' AND btrim(name) <> '' AND btrim(stock_unit) <> '')`
  - `CHECK (price IS NULL OR price >= 0)`
  - `CHECK (purchase_price IS NULL OR purchase_price >= 0)`
  - `CHECK (archived_at IS NULL OR is_active = false)`
  - `CHECK (archived_at IS NOT NULL OR archived_by IS NULL)`
  - `idx_products_biz_active` on `(business_id, created_at DESC) WHERE archived_at IS NULL`
  - `idx_products_biz_category` on `(business_id, category_id) WHERE category_id IS NOT NULL`
  - `idx_products_archived_by` on `(archived_by)`

#### `public.inventory_balances`
- **Ownership:** Business-scoped, 1:1 with `products`. Auto-created on `AFTER INSERT ON products` (`auto_init_inventory_balance` `SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'`, inserting `(NEW.business_id, NEW.id, 0)`).
- **Columns:**
  - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
  - `business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT`
  - `product_id uuid NOT NULL UNIQUE`
  - `quantity integer NOT NULL DEFAULT 0`
  - `low_stock_threshold integer NOT NULL DEFAULT 0`
  - `created_at timestamptz NOT NULL DEFAULT now()`
  - `updated_at timestamptz NOT NULL DEFAULT now()`
- **Constraints & Indexes:**
  - `UNIQUE (business_id, product_id)`
  - Composite FK: `FOREIGN KEY (business_id, product_id) REFERENCES public.products(business_id, id) ON DELETE RESTRICT`
  - `CHECK (quantity >= 0)`
  - `CHECK (low_stock_threshold >= 0)`
  - `idx_inventory_balances_biz_low_stock` on `(business_id, quantity, low_stock_threshold) WHERE quantity <= low_stock_threshold`

#### `public.inventory_movements`
- **Ownership:** Business-scoped, strictly append-only stock ledger.
- **Columns:**
  - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
  - `business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT`
  - `product_id uuid NOT NULL`
  - `product_name_snapshot text NOT NULL`
  - `movement_type text NOT NULL`
  - `quantity_delta integer NOT NULL`
  - `quantity_before integer NOT NULL`
  - `quantity_after integer NOT NULL`
  - `reason text NOT NULL`
  - `client_request_id uuid NOT NULL`
  - `created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT`
  - `created_at timestamptz NOT NULL DEFAULT now()`
- **Constraints & Indexes:**
  - `UNIQUE (business_id, id)` *(composite FK target for `invoice_items`)*
  - `UNIQUE (business_id, client_request_id)` *(tenant-scoped idempotency)*
  - Composite FK: `FOREIGN KEY (business_id, product_id) REFERENCES public.products(business_id, id) ON DELETE RESTRICT`
  - `CHECK (btrim(product_name_snapshot) <> '' AND btrim(reason) <> '')`
  - `CHECK (movement_type IN ('stock_in', 'adjustment', 'invoice_sale', 'invoice_cancellation'))`
  - `CHECK (quantity_delta <> 0)`
  - `CHECK (movement_type <> 'stock_in' OR quantity_delta > 0)`
  - `CHECK (movement_type <> 'invoice_sale' OR quantity_delta < 0)`
  - `CHECK (movement_type <> 'invoice_cancellation' OR quantity_delta > 0)`
  - `CHECK (quantity_before >= 0 AND quantity_after >= 0)`
  - `CHECK (quantity_after = quantity_before + quantity_delta)`
  - `idx_inventory_movements_biz_created` on `(business_id, created_at DESC)`
  - `idx_inventory_movements_biz_product_created` on `(business_id, product_id, created_at DESC)`
  - `idx_inventory_movements_created_by` on `(created_by)`

---

### 3.3 Customers, Design Studio & Standalone Invoicing

#### `public.customers`
- **Ownership:** Business-scoped billing contact directory (no `auth.users` coupling).
- **Columns:**
  - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
  - `business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE`
  - `name text NOT NULL`
  - `company_name text`
  - `phone text`
  - `email text`
  - `billing_address text`
  - `tax_id text`
  - `notes text`
  - `is_active boolean NOT NULL DEFAULT true`
  - `created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT`
  - `created_at timestamptz NOT NULL DEFAULT now()`
  - `updated_at timestamptz NOT NULL DEFAULT now()`
- **Constraints & Indexes:**
  - `UNIQUE (business_id, id)` *(composite FK target)*
  - `CHECK (btrim(name) <> '')`
  - `UNIQUE INDEX idx_customers_biz_dedupe` on `(business_id, lower(btrim(name)), COALESCE(NULLIF(regexp_replace(COALESCE(phone, ''), '\D', '', 'g'), ''), ''))`
  - `idx_customers_biz_active` on `(business_id, created_at DESC) WHERE is_active = true`
  - `idx_customers_created_by` on `(created_by)`

#### `public.invoice_themes`
- **Ownership:** Business-scoped Design Studio templates.
- **Columns:**
  - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
  - `business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE`
  - `name text NOT NULL`
  - `template_key text NOT NULL DEFAULT 'classic_corporate'`
  - `is_default boolean NOT NULL DEFAULT false`
  - Color tokens: `primary_color`, `accent_color`, `text_color`, `muted_color`, `surface_color` (`text NOT NULL`)
  - Typography & asset layout: `font_family` (`'manrope' | 'space_grotesk' | 'classic_serif' | 'system_sans'`), `logo_url`, `logo_position` (`'left' | 'center' | 'right'`), `signature_url`, `signature_position` (`'left' | 'center' | 'right'`), `signature_label`, `background_image_url`, `background_opacity numeric(3,2)`, `watermark_logo_url`, `watermark_opacity numeric(3,2)`, `watermark_size integer`, `watermark_position` (`'center' | 'diagonal' | 'top_right' | 'bottom_right' | 'top_left' | 'bottom_left'`)
  - Content & toggles: `header_text`, `footer_text`, `terms_and_conditions`, `show_bank_details boolean NOT NULL DEFAULT true`, `show_upi_details boolean NOT NULL DEFAULT true`, `show_sku_column boolean NOT NULL DEFAULT true`
  - `created_at timestamptz NOT NULL DEFAULT now()`, `updated_at timestamptz NOT NULL DEFAULT now()`
- **Constraints & Indexes:**
  - `UNIQUE (business_id, id)` *(composite FK target)*
  - `CHECK (template_key IN ('classic_corporate', 'modern_minimal', 'bold_ledger', 'custom'))`
  - `CHECK (background_opacity >= 0 AND background_opacity <= 1 AND watermark_opacity >= 0 AND watermark_opacity <= 1)`
  - `CHECK (watermark_size BETWEEN 60 AND 600)`
  - `UNIQUE INDEX idx_invoice_themes_one_default_per_biz` on `(business_id) WHERE is_default = true`

#### `public.invoice_sequences`
- **Ownership:** Business-scoped, per-financial-year sequential counter.
- **Columns:**
  - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
  - `business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT`
  - `financial_year text NOT NULL`
  - `last_number integer NOT NULL DEFAULT 0`
  - `updated_at timestamptz NOT NULL DEFAULT now()`
- **Constraints & Indexes:**
  - `UNIQUE (business_id, financial_year)`
  - `CHECK (last_number >= 0)`
  - `CHECK (financial_year ~ '^([0-9]{2}-[0-9]{2}|[0-9]{4})$')` *(supports both Apr–Mar `26-27` and calendar `2026`)*

#### `public.invoices`
- **Ownership:** Business-scoped financial document.
- **Columns:**
  - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
  - `business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT`
  - `theme_id uuid`
  - `customer_id uuid`
  - `invoice_number text`
  - `financial_year text`
  - `invoice_date date NOT NULL DEFAULT CURRENT_DATE`
  - `due_date date`
  - `status text NOT NULL DEFAULT 'draft'`
  - `payment_status text NOT NULL DEFAULT 'unpaid'`
  - Customer snapshot: `is_walk_in boolean NOT NULL DEFAULT false`, `customer_name text NOT NULL`, `customer_company text`, `customer_phone text`, `customer_email text`, `customer_address text`, `customer_tax_id text`
  - Monetary totals (`numeric(12,2) NOT NULL DEFAULT 0`): `gross_amount`, `item_discount_total`, `subtotal`, `overall_discount_type` (`'none' | 'fixed' | 'percent'`), `overall_discount_value`, `overall_discount_amount`, `tax_rate numeric(5,2) NOT NULL DEFAULT 0`, `tax_amount`, `total_amount`, `amount_received`, `outstanding_amount`
  - `notes text`, `terms_and_conditions text`, `footer_text text`
  - Frozen JSON snapshots: `business_snapshot jsonb`, `theme_snapshot jsonb`
  - Lifecycle & idempotency: `stock_deducted boolean NOT NULL DEFAULT false`, `stock_restored boolean NOT NULL DEFAULT false`, `issue_request_id uuid`, `cancel_request_id uuid`, `issued_at timestamptz`, `issued_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT`, `cancelled_at timestamptz`, `cancelled_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT`, `cancellation_reason text`, `created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT`, `created_at timestamptz NOT NULL DEFAULT now()`, `updated_at timestamptz NOT NULL DEFAULT now()`
- **Constraints & Indexes:**
  - `UNIQUE (business_id, id)` *(composite FK target)*
  - Composite nullable FKs (Postgres 17 column-list syntax):
    - `FOREIGN KEY (business_id, theme_id) REFERENCES public.invoice_themes(business_id, id) ON DELETE SET NULL (theme_id)`
    - `FOREIGN KEY (business_id, customer_id) REFERENCES public.customers(business_id, id) ON DELETE SET NULL (customer_id)`
  - `UNIQUE INDEX idx_invoices_biz_number` on `(business_id, invoice_number) WHERE invoice_number IS NOT NULL`
  - `UNIQUE INDEX idx_invoices_biz_issue_req` on `(business_id, issue_request_id) WHERE issue_request_id IS NOT NULL`
  - `UNIQUE INDEX idx_invoices_biz_cancel_req` on `(business_id, cancel_request_id) WHERE cancel_request_id IS NOT NULL`
  - `CHECK (status IN ('draft', 'issued', 'cancelled'))`
  - `CHECK (payment_status IN ('unpaid', 'partial', 'paid'))`
  - `CHECK (invoice_date >= DATE '2000-01-01')`
  - `CHECK (financial_year IS NULL OR financial_year ~ '^([0-9]{2}-[0-9]{2}|[0-9]{4})$')`
  - `CHECK (status = 'draft' OR (invoice_number IS NOT NULL AND financial_year IS NOT NULL AND business_snapshot IS NOT NULL AND theme_snapshot IS NOT NULL))`
  - `CHECK (status <> 'cancelled' OR (cancelled_at IS NOT NULL AND btrim(COALESCE(cancellation_reason, '')) <> ''))`
  - `CHECK (overall_discount_type IN ('none', 'fixed', 'percent'))`
  - `CHECK (overall_discount_type <> 'percent' OR overall_discount_value <= 100)`
  - `CHECK (tax_rate >= 0 AND tax_rate <= 100)`
  - `CHECK (gross_amount >= 0 AND item_discount_total >= 0 AND subtotal >= 0 AND overall_discount_value >= 0 AND overall_discount_amount >= 0 AND tax_amount >= 0 AND total_amount >= 0 AND amount_received >= 0 AND outstanding_amount >= 0)`
  - `CHECK (amount_received <= total_amount)`
  - `idx_invoices_biz_status_date` on `(business_id, status, invoice_date DESC)`
  - `idx_invoices_biz_customer` on `(business_id, customer_id) WHERE customer_id IS NOT NULL`
  - `idx_invoices_biz_theme` on `(business_id, theme_id) WHERE theme_id IS NOT NULL`
  - `idx_invoices_created_by` on `(created_by)`
  - `idx_invoices_issued_by` on `(issued_by) WHERE issued_by IS NOT NULL`
  - `idx_invoices_cancelled_by` on `(cancelled_by) WHERE cancelled_by IS NOT NULL`

#### `public.invoice_items`
- **Ownership:** Business-scoped child of `invoices`.
- **Columns:**
  - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
  - `business_id uuid NOT NULL`
  - `invoice_id uuid NOT NULL`
  - `product_id uuid NOT NULL`
  - `sort_order integer NOT NULL DEFAULT 0`
  - `product_name_snapshot text NOT NULL`
  - `sku_snapshot text NOT NULL`
  - `stock_unit_snapshot text NOT NULL`
  - `master_unit_price numeric(12,2)`
  - `unit_price numeric(12,2) NOT NULL`
  - `quantity integer NOT NULL`
  - `discount_type text NOT NULL DEFAULT 'none'`
  - `discount_value numeric(12,2) NOT NULL DEFAULT 0`
  - `discount_amount numeric(12,2) NOT NULL DEFAULT 0`
  - `line_gross numeric(12,2) NOT NULL DEFAULT 0`
  - `line_total numeric(12,2) NOT NULL DEFAULT 0`
  - `issue_movement_id uuid`
  - `restore_movement_id uuid`
  - `created_at timestamptz NOT NULL DEFAULT now()`
- **Constraints & Indexes:**
  - Composite FKs:
    - `FOREIGN KEY (business_id, invoice_id) REFERENCES public.invoices(business_id, id) ON DELETE CASCADE`
    - `FOREIGN KEY (business_id, product_id) REFERENCES public.products(business_id, id) ON DELETE RESTRICT`
    - `FOREIGN KEY (business_id, issue_movement_id) REFERENCES public.inventory_movements(business_id, id) ON DELETE RESTRICT`
    - `FOREIGN KEY (business_id, restore_movement_id) REFERENCES public.inventory_movements(business_id, id) ON DELETE RESTRICT`
  - `CHECK (quantity > 0 AND unit_price >= 0 AND (master_unit_price IS NULL OR master_unit_price >= 0))`
  - `CHECK (discount_type IN ('none', 'fixed', 'percent') AND (discount_type <> 'percent' OR discount_value <= 100) AND discount_value >= 0 AND discount_amount >= 0 AND line_gross >= 0 AND line_total >= 0)`
  - `idx_invoice_items_invoice_sort` on `(invoice_id, sort_order ASC, id ASC)`
  - `idx_invoice_items_biz_product` on `(business_id, product_id)`
  - `idx_invoice_items_issue_movement` on `(issue_movement_id) WHERE issue_movement_id IS NOT NULL`
  - `idx_invoice_items_restore_movement` on `(restore_movement_id) WHERE restore_movement_id IS NOT NULL`

#### `public.invoice_payments`
- **Ownership:** Business-scoped, append-only payment ledger.
- **Columns:**
  - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
  - `business_id uuid NOT NULL`
  - `invoice_id uuid NOT NULL`
  - `amount numeric(12,2) NOT NULL`
  - `payment_date date NOT NULL DEFAULT CURRENT_DATE`
  - `payment_method text NOT NULL`
  - `reference_number text`
  - `notes text`
  - `client_request_id uuid NOT NULL`
  - `created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT`
  - `created_at timestamptz NOT NULL DEFAULT now()`
- **Constraints & Indexes:**
  - Composite FK: `FOREIGN KEY (business_id, invoice_id) REFERENCES public.invoices(business_id, id) ON DELETE RESTRICT`
  - `UNIQUE (business_id, client_request_id)`
  - `CHECK (amount > 0 AND payment_method IN ('Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Other'))`
  - `idx_invoice_payments_biz_invoice` on `(business_id, invoice_id, payment_date DESC)`
  - `idx_invoice_payments_created_by` on `(created_by)`

#### `public.invoice_audit_logs`
- **Ownership:** Business-scoped, append-only audit trail (with `delete_invoice_draft` scoped cleanup).
- **Columns:**
  - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
  - `business_id uuid NOT NULL`
  - `invoice_id uuid NOT NULL`
  - `action text NOT NULL`
  - `actor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT`
  - `details jsonb NOT NULL DEFAULT '{}'::jsonb`
  - `created_at timestamptz NOT NULL DEFAULT now()`
- **Constraints & Indexes:**
  - Composite FK: `FOREIGN KEY (business_id, invoice_id) REFERENCES public.invoices(business_id, id) ON DELETE CASCADE`
  - `CHECK (action IN ('draft_created', 'draft_updated', 'issued', 'payment_recorded', 'cancelled'))`
  - `idx_invoice_audit_logs_biz_invoice` on `(business_id, invoice_id, created_at ASC)`
  - `idx_invoice_audit_logs_actor_id` on `(actor_id)`

---

## 4. RLS, Role Matrix & Tenant-Isolation Strategy

### 4.1 Privilege Hardening
1. **No Event Triggers:** Every migration enables RLS explicitly via `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;` (no `CREATE EVENT TRIGGER rls_auto_enable()`, which fails without superuser privileges on hosted `supabase db push`). Do **not** enable `FORCE ROW LEVEL SECURITY` on `businesses` or `business_memberships` so `SECURITY DEFINER` helpers owned by `postgres` evaluate without recursion.
2. **Revoke Defaults Without Breaking `service_role`:** Revoke default `ALL` privileges from `PUBLIC`, `anon`, and `authenticated` on `public` tables, sequences, and functions (preserving `service_role` for admin/verification tooling); grant only explicit `SELECT` (or scoped `INSERT`/`UPDATE`/`DELETE` on direct-write tables) and `EXECUTE` on vetted RPCs to `authenticated`.
3. **Zero `anon` Business Access:** `anon` has zero `SELECT`/`EXECUTE` privileges on any `public` business table or RPC.

### 4.2 Membership Helper Functions (`SECURITY DEFINER`)
```sql
-- Returns true only when the caller has an ACTIVE membership in an ACTIVE business
CREATE OR REPLACE FUNCTION public.is_business_member(p_business_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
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

CREATE OR REPLACE FUNCTION public.has_business_role(p_business_id uuid, p_roles text[])
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'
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
```
- `REVOKE ALL ON FUNCTION ... FROM PUBLIC, anon;` and `GRANT EXECUTE ... TO authenticated, service_role, postgres;`.
- `ALTER DEFAULT PRIVILEGES` / function security: all `SECURITY DEFINER` trigger functions (`handle_new_user`, `assign_product_sku`, `auto_init_inventory_balance`, `protect_*`) also specify `SET search_path TO 'pg_catalog', 'public'` and revoke `EXECUTE` from `PUBLIC, anon, authenticated`.

### 4.3 Workspace Role Matrix (`owner` / `admin` / `staff`)

| Capability | `owner` | `admin` | `staff` | Enforcement |
|---|---|---|---|---|
| View business workspace, catalog, stock, customers, invoices, themes | Yes | Yes | Yes | `is_business_member(business_id)` |
| List teammates' names & emails | Yes | Yes | No | `list_business_members(p_business_id)` RPC (`owner`, `admin`) |
| Manage team memberships & roles (`invite` / `update_role` / `remove`) | Yes | No | No | `manage_business_membership` RPC (`owner` only; enforces last-owner invariant) |
| Update `businesses` profile & `business_settings` (incl. tax/prefixes) | Yes | Yes | No | `update_business` / `update_business_settings` RPCs (`owner`, `admin`) |
| Manage `product_categories`, `products`, `customers` | Yes | Yes | Yes | RLS (`owner`, `admin`, `staff`) + `BEFORE INSERT OR UPDATE` protection triggers |
| Archive products (`archive_product`) & set `low_stock_threshold` | Yes | Yes | No | RPC (`owner`, `admin`) |
| Record `stock_in` / `adjustment` (`record_inventory_movement`) | Yes | Yes | Yes | RPC (`owner`, `admin`, `staff`) |
| Manage `invoice_themes` & `set_default_invoice_theme` | Yes | Yes | No | RLS / RPC (`owner`, `admin`) |
| Save/delete invoice drafts (`save_invoice_draft`, `delete_invoice_draft`) | Yes | Yes | Yes | RPC (`owner`, `admin`, `staff`) |
| Issue invoices (`issue_invoice`) & record payments (`record_invoice_payment`) | Yes | Yes | Yes | RPC (`owner`, `admin`, `staff`) |
| Cancel issued invoices (`cancel_invoice`) | Yes | Yes | No | RPC (`owner`, `admin`) — destructive financial voiding restricted to managers |

### 4.4 Per-Table RLS & Mutation Surface

All direct-write `INSERT` policies specify `WITH CHECK`, and all direct-write `UPDATE` policies specify **both** `USING` and `WITH CHECK`.

| Table | `SELECT` Policy (`TO authenticated`) | Direct `INSERT` / `UPDATE` / `DELETE` | Mutation Path |
|---|---|---|---|
| `user_profiles` | `id = (SELECT auth.uid())` | `UPDATE` own row (`USING` + `WITH CHECK (id = (SELECT auth.uid()))`) restricted to `(full_name, avatar_url)`; `email` & `default_business_id` locked against direct tampering | Signup trigger + `set_default_business` RPC + `list_business_members` RPC for team lookup |
| `businesses` | `is_business_member(id)` | **Blocked** | `create_business_workspace`, `update_business` RPCs |
| `business_memberships` | `user_id = (SELECT auth.uid()) OR has_business_role(business_id, ARRAY['owner','admin'])` | **Blocked** | `create_business_workspace`, `manage_business_membership` RPCs |
| `business_settings` | `is_business_member(business_id)` | **Blocked** | `create_business_workspace`, `update_business_settings` RPCs |
| `sku_sequences` | **Blocked** | **Blocked** | Internal `assign_product_sku` trigger + `create_business_workspace` |
| `product_categories` | `is_business_member(business_id)` | `INSERT`/`UPDATE`/`DELETE` via `has_business_role(business_id, ARRAY['owner','admin','staff'])` | Direct RLS + `BEFORE UPDATE` `business_id` lock trigger |
| `products` | `is_business_member(business_id)` | `INSERT`/`UPDATE` via `has_business_role(business_id, ARRAY['owner','admin','staff'])`; `DELETE` **Blocked** | Direct RLS + `protect_product_immutable_fields` (`BEFORE INSERT OR UPDATE` trigger) |
| `customers` | `is_business_member(business_id)` | `INSERT`/`UPDATE`/`DELETE` via `has_business_role(business_id, ARRAY['owner','admin','staff'])` | Direct RLS (`created_by = (SELECT auth.uid())` on `INSERT`) + `BEFORE UPDATE` trigger locking `business_id` & `created_by` |
| `invoice_themes` | `is_business_member(business_id)` | `INSERT`/`UPDATE`/`DELETE` via `has_business_role(business_id, ARRAY['owner','admin'])` | Direct RLS + triggers locking `business_id`, forcing `is_default` mutations through `set_default_invoice_theme`, and blocking direct `DELETE` of the default theme |
| `inventory_balances` | `is_business_member(business_id)` | **Blocked** | `auto_init_inventory_balance`, `record_inventory_movement`, `update_low_stock_threshold` |
| `inventory_movements` | `is_business_member(business_id)` | **Blocked** | `record_inventory_movement` RPC only + append-only trigger |
| `invoice_sequences` | **Blocked** | **Blocked** | `issue_invoice` RPC only |
| `invoices` | `is_business_member(business_id)` | **Blocked** | `save_invoice_draft`, `delete_invoice_draft`, `issue_invoice`, `cancel_invoice`, `record_invoice_payment` |
| `invoice_items` | `is_business_member(business_id)` | **Blocked** | `save_invoice_draft`, `delete_invoice_draft`, `issue_invoice`, `cancel_invoice` |
| `invoice_payments` | `is_business_member(business_id)` | **Blocked** | `record_invoice_payment` RPC only + append-only trigger |
| `invoice_audit_logs` | `is_business_member(business_id)` | **Blocked** | Invoice RPCs only + append-only trigger (draft-delete exception) |

### 4.5 Storage Bucket Isolation (`product-images` & `invoice-assets`)
- **Bucket Privacy:** Both `product-images` and `invoice-assets` are configured as **private** buckets (`public = false`, `file_size_limit = 5242880`, `allowed_mime_types = ['image/jpeg', 'image/png', 'image/webp']`). Assets are rendered in-app via signed URLs (`createSignedUrl`), preventing public leakage of authorized signatures or internal catalog images.
- **Safe `CASE WHEN` Short-Circuit UUID Guard:** PostgreSQL does **not** guarantee left-to-right evaluation of `AND` predicates; therefore all storage policies wrap `::uuid` inside `CASE WHEN` so non-UUID object names never cause `22P02` errors, require a non-empty filename after `<business_id>/`, and reject `..` path traversal segments:
  ```sql
  -- Example SELECT policy TO authenticated on storage.objects
  bucket_id IN ('product-images', 'invoice-assets')
  AND CASE
    WHEN name ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[^/]+'
         AND name !~ '(^|/)\.\.(/|$)'
    THEN public.is_business_member(split_part(name, '/', 1)::uuid)
    ELSE false
  END
  ```
- **Bucket-Specific Write Policies (`TO authenticated`, with both `USING` and `WITH CHECK` on `UPDATE`):**
  - `product-images` `INSERT`/`UPDATE`/`DELETE`: requires `has_business_role(..., ARRAY['owner','admin','staff'])`.
  - `invoice-assets` `INSERT`/`UPDATE`/`DELETE`: requires `has_business_role(..., ARRAY['owner','admin'])`.

---

## 5. Inventory Transaction Safety & Concurrency

1. **Per-Business SKU Generation & Normalization (`assign_product_sku`):**
   - `BEFORE INSERT OR UPDATE ON public.products` (`SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'`) trims `sku` and `stock_unit`.
   - On `UPDATE`, blank `sku` is rejected (`22023`).
   - On `INSERT`, if `sku` is blank:
     1. Defensive upsert: `INSERT INTO public.sku_sequences (business_id, last_number) VALUES (NEW.business_id, 0) ON CONFLICT (business_id) DO NOTHING;`
     2. Lock `sku_sequences WHERE business_id = NEW.business_id FOR UPDATE`.
     3. Read `COALESCE(NULLIF(btrim(sku_prefix), ''), 'SKU-')` from `business_settings`.
     4. Loop `v_seq := v_seq + 1` until `NOT EXISTS` in `products` (matching `(NEW.business_id, lower(btrim(sku)))`), then persist `last_number = v_seq` back to `sku_sequences` once found.
2. **Direct-Write Guard (`protect_product_immutable_fields`, `BEFORE INSERT OR UPDATE ON products`):**
   - On `INSERT`: rejects (`42501`) if `archived_at IS NOT NULL`, `archived_by IS NOT NULL`, or `is_active IS DISTINCT FROM true`.
   - On `UPDATE`: unconditionally blocks changes to `id`, `business_id`, and `created_at`. Outside `current_setting('app.product_archive_rpc_active', true) = 'true'`, blocks any modification to `archived_at`, `archived_by`, or `is_active`, and rejects any edit on already-archived rows (`OLD.archived_at IS NOT NULL`).
3. **Auto-Balance Initialization (`auto_init_inventory_balance`):**
   - `AFTER INSERT ON public.products` (`SECURITY DEFINER SET search_path TO 'pg_catalog', 'public'`) inserts `(NEW.business_id, NEW.id, 0)` into `inventory_balances` `ON CONFLICT (product_id) DO NOTHING`.
4. **Companion Inventory RPCs:**
   - `archive_product(p_business_id uuid, p_product_id uuid)`: verifies `has_business_role(p_business_id, ARRAY['owner','admin'])` first, locks `products WHERE id = p_product_id AND business_id = p_business_id FOR UPDATE`, sets `app.product_archive_rpc_active = 'true'`, sets `archived_at = COALESCE(archived_at, now())`, `archived_by = COALESCE(archived_by, v_user_id)`, `is_active = false`, and resets `app.product_archive_rpc_active = 'false'`.
   - `update_low_stock_threshold(p_business_id uuid, p_product_id uuid, p_low_stock_threshold integer)`: verifies `has_business_role(p_business_id, ARRAY['owner','admin'])` first, validates `>= 0`, verifies product exists in `p_business_id` and is unarchived, and updates `inventory_balances.low_stock_threshold`.
5. **Atomic Stock Mutation (`record_inventory_movement`):**
   - Signature: `record_inventory_movement(p_business_id uuid, p_product_id uuid, p_movement_type text, p_quantity_delta integer, p_reason text, p_client_request_id uuid)`
   - **Strict Execution Order:**
     1. Authenticate caller (`auth.uid()`); verify `has_business_role(p_business_id, ARRAY['owner','admin','staff'])` **before** touching any table or idempotency check.
     2. Validate non-null inputs, movement type (`stock_in`, `adjustment`, `invoice_sale`, `invoice_cancellation`), sign rules, and non-blank `reason`. Reject `invoice_sale`/`invoice_cancellation` unless `current_setting('app.invoice_rpc_active', true) = 'true'`.
     3. Acquire `pg_advisory_xact_lock(hashtextextended(p_business_id::text || ':' || p_client_request_id::text, 0))`.
     4. Check `inventory_movements WHERE business_id = p_business_id AND client_request_id = p_client_request_id`: return existing row on payload match, or raise `23505` on payload mismatch.
     5. Lock `products WHERE id = p_product_id AND business_id = p_business_id FOR SHARE`; reject missing, cross-tenant, or inactive/archived (`v_product.archived_at IS NOT NULL OR NOT v_product.is_active`) products — except `invoice_cancellation` inside trusted invoice RPC.
     6. Defensive `INSERT INTO public.inventory_balances (business_id, product_id, quantity) VALUES (p_business_id, p_product_id, 0) ON CONFLICT (product_id) DO NOTHING;`, then lock `inventory_balances WHERE business_id = p_business_id AND product_id = p_product_id FOR UPDATE`.
     7. Compute `v_quantity_after := v_balance.quantity + p_quantity_delta`; raise `22003` if `< 0`.
     8. Update `inventory_balances.quantity` and insert immutable `inventory_movements` row in the same transaction.
6. **Frontend Query Rule:** Every Supabase client query on business tables must also explicitly filter `.eq('business_id', activeBusinessId)` so multi-business users never mix rows in client state.

---

## 6. Invoice Lifecycle, Tax/FY Rules & Consistency

1. **Drafting (`save_invoice_draft`):**
   - Requires `has_business_role(p_business_id, ARRAY['owner','admin','staff'])` first.
   - When editing an existing draft, locks `invoices WHERE id = p_invoice_id AND business_id = p_business_id FOR UPDATE` and enforces `v_invoice.status = 'draft'` (never allows mutating `business_id`).
   - Validates `customer_id` (cleared to `NULL` when `is_walk_in = true`) and `theme_id` belong to `p_business_id`.
   - For each line item: verifies `products` belongs to `p_business_id` and is active/unarchived (`archived_at IS NULL AND is_active = true`); reads `products.price` (`master_unit_price`); **requires explicit `unit_price` when `products.price IS NULL`** (never silently coerces `NULL` to `0`).
   - Authoritatively computes line/overall discounts, `tax_rate` & `tax_amount` (only when `business_settings.tax_enabled = true`, rounded to 2 decimals on `subtotal - overall_discount_amount`), populates `customer_company` and `footer_text`, writes `invoices` + `invoice_items`, and appends `draft_created` / `draft_updated`. Never touches `inventory_balances` or `invoice_sequences`.
2. **Issuance (`issue_invoice(p_business_id, p_invoice_id, p_issue_request_id)`):**
   - Verify `has_business_role(p_business_id, ARRAY['owner','admin','staff'])` **first**.
   - Acquire advisory locks on `(p_business_id, p_issue_request_id)` and `(p_business_id, p_invoice_id)`; check business-scoped `issue_request_id` idempotency (`WHERE business_id = p_business_id AND issue_request_id = p_issue_request_id`).
   - Lock `invoices WHERE id = p_invoice_id AND business_id = p_business_id FOR UPDATE`; verify `status = 'draft'`, `stock_deducted = false`, and `>= 1` line item.
   - Lock `businesses` and `business_settings` `FOR SHARE`; verify `is_active = true`; verify tax consistency (`IF NOT v_settings.tax_enabled AND (v_invoice.tax_amount <> 0 OR v_invoice.tax_rate <> 0) THEN RAISE`, and if `tax_enabled`, verify `businesses.tax_id` is non-blank).
   - Compute `financial_year` based on `business_settings.financial_year_type` (`apr_mar` -> `'26-27'`, `jan_dec` -> `'2026'`).
   - `INSERT ... ON CONFLICT DO NOTHING` + `SELECT ... FOR UPDATE` on `invoice_sequences (business_id, financial_year)`; increment `last_number` and format `<invoice_prefix>/<FY>/<0001>`.
   - Set transaction-local `app.invoice_rpc_active = 'true'`.
   - Loop `invoice_items` **`ORDER BY product_id ASC, sort_order ASC, id ASC`** (deadlock prevention); compute deterministic `md5('invoice_issue:' || p_business_id::text || ':' || p_invoice_id::text || ':' || v_item.id::text)::uuid`; call `record_inventory_movement(p_business_id, v_item.product_id, 'invoice_sale', -v_item.quantity, ...)`; record `issue_movement_id` on `invoice_items WHERE id = v_item.id AND business_id = p_business_id`. Any insufficient-stock or archived-product failure rolls back the entire transaction (no partial deduction, no burned invoice number).
   - Freeze `business_snapshot` (merging `businesses` + `business_settings`, masking `tax_id` if `tax_enabled = false`) and `theme_snapshot` (consistent JSONB shape in both selected-theme and fallback branches, including all logo/signature/background/watermark fields and `COALESCE(v_invoice.footer_text, v_theme.footer_text, v_settings.default_footer)` / `default_terms`).
   - Transition `status = 'issued'`, `stock_deducted = true`, `outstanding_amount = total_amount`, `payment_status = CASE WHEN total_amount = 0 OR amount_received >= total_amount THEN 'paid' WHEN amount_received > 0 THEN 'partial' ELSE 'unpaid' END`, reset `app.invoice_rpc_active = 'false'`, and append `'issued'` audit log.
3. **Payments (`record_invoice_payment`):**
   - Verifies membership/role first -> advisory lock on `(p_business_id, p_client_request_id)` -> business-scoped idempotency -> lock `invoices WHERE id = p_invoice_id AND business_id = p_business_id FOR UPDATE` -> verify `status = 'issued'` -> reject `amount <= 0` or `amount_received + amount > total_amount` -> insert immutable `invoice_payments` -> update `amount_received`, `outstanding_amount`, `payment_status` (`partial` / `paid`) -> append `'payment_recorded'` log.
4. **Cancellation (`cancel_invoice(p_business_id, p_invoice_id, p_reason, p_confirm_restore_stock, p_cancel_request_id)`):**
   - Requires `has_business_role(p_business_id, ARRAY['owner','admin'])` first, non-blank `p_reason`, and `p_confirm_restore_stock = true`.
   - Business-scoped idempotency on `(p_business_id, p_cancel_request_id)`.
   - Sets `app.invoice_rpc_active = 'true'`, loops `invoice_items WHERE invoice_id = p_invoice_id AND business_id = p_business_id AND restore_movement_id IS NULL` **`ORDER BY product_id ASC, sort_order ASC, id ASC`**, restores stock via `record_inventory_movement(p_business_id, v_item.product_id, 'invoice_cancellation', +v_item.quantity, ...)` with deterministic `md5('invoice_cancel:' || p_business_id::text || ':' || p_invoice_id::text || ':' || v_item.id::text)::uuid` (explicitly permitted even if archived after issuance), marks `status = 'cancelled'`, `stock_restored = true`, sets `outstanding_amount = 0` (preserving `amount_received` & `invoice_payments` history for audit; see Section 7 for paid-invoice cancellation policy), resets `app.invoice_rpc_active = 'false'`, and logs `'cancelled'`.
5. **Draft Deletion (`delete_invoice_draft(p_business_id, p_invoice_id)`):**
   - Verifies `has_business_role` first, locks draft `WHERE id = p_invoice_id AND business_id = p_business_id FOR UPDATE`, verifies `status = 'draft'`, sets `app.invoice_draft_delete_active = 'true'`, deletes `invoice_items`, deletes `invoice_audit_logs` **before** deleting `invoices` (so `prevent_invoice_ledger_mutation` confirms parent `status = 'draft'`), and resets `app.invoice_draft_delete_active = 'false'`.
6. **Immutability Triggers:**
   - `trg_invoices_immutability` (`BEFORE UPDATE OR DELETE ON invoices`, sorted before `trg_invoices_updated_at`):
     - Blocks `DELETE` unless `OLD.status = 'draft'`.
     - Outside `app.invoice_rpc_active = 'true'`, permits **only** `ON DELETE SET NULL (theme_id)` / `(customer_id)` transitions (`theme_id -> NULL` or `customer_id -> NULL` with every other column — including `business_id`, `issue_request_id`, `cancel_request_id`, `tax_rate`, `customer_company`, `footer_text`, `created_by`, `created_at` — unchanged) on **both** `'issued'` and `'cancelled'` invoices.
     - Under `app.invoice_rpc_active = 'true'`, blocks all updates on `'cancelled'`, and on `'issued'` strictly allows only `'issued' -> 'cancelled'` transition, payment totals, cancellation metadata, and `stock_restored`.
   - `enforce_invoice_items_immutability`: blocks `INSERT`/`UPDATE`/`DELETE` when parent invoice is not `'draft'`, except under `app.invoice_rpc_active = 'true'` **only** when parent `status = 'issued'`, all product/pricing columns are unchanged, and `OLD.issue_movement_id IS NULL` (linking issue movement) or `OLD.restore_movement_id IS NULL` (linking restore movement).
   - `prevent_invoice_ledger_mutation`: unconditionally blocks `UPDATE`/`DELETE` on `invoice_payments`, and on `invoice_audit_logs` except `DELETE` when `app.invoice_draft_delete_active = 'true'` AND `EXISTS (SELECT 1 FROM public.invoices WHERE id = OLD.invoice_id AND business_id = OLD.business_id AND status = 'draft')`.

---

## 7. Decisions Requiring Approval Before Part 1.4 Migrations

1. **Migration Scope (All 15+1 Tables in 1.4 vs Staged):** Confirm creating the complete schema (`user_profiles`, `businesses`, `business_memberships`, `business_settings`, `sku_sequences`, `product_categories`, `products`, `inventory_balances`, `inventory_movements`, `customers`, `invoice_themes`, `invoice_sequences`, `invoices`, `invoice_items`, `invoice_payments`, `invoice_audit_logs`) cleanly in ordered Part 1.4 migrations so Phase 2 & 3 only build UI/services without schema churn.
2. **`sku_sequences` Helper Table vs `business_settings.sku_next_seq`:** Confirm adding the lightweight `sku_sequences (business_id PK, last_number)` table to eliminate row-lock contention between product creation and `update_business_settings`.
3. **Storage Bucket Privacy (`product-images` & `invoice-assets`):** Confirm making **both** buckets private (`public = false`) and serving images via signed URLs (recommended for security, especially for authorized signatures in `invoice-assets`), vs keeping `product-images` public-read.
4. **Role Matrix (`staff` Permissions):** Confirm whether `staff` should be allowed to `issue_invoice` and `record_invoice_payment` (while `cancel_invoice`, `archive_product`, `update_business*`, and membership management are restricted to `owner`/`admin`), or if `issue_invoice` should also require `owner`/`admin`.
5. **Cancelling Partially/Fully Paid Invoices:** Confirm whether `cancel_invoice` should be allowed on invoices with `amount_received > 0` (setting `outstanding_amount = 0` while preserving `invoice_payments` for audit), or whether cancelling an invoice with recorded payments should be blocked until refunds/reversals are supported.
6. **Currency & Fractional Quantities:** Confirm keeping integer `quantity` on `inventory_balances`/`inventory_movements`/`invoice_items` (matching `reference/`) vs switching to `numeric(12,3)` for fractional weights/volumes, and confirm default currency/FY (`INR` + `apr_mar` default with configurable `USD`/`EUR` + `jan_dec` options).
7. **Tax Calculation Mode:** Confirm single flat invoice-level tax rate (`default_tax_rate` applied to `subtotal - overall_discount_amount` when `tax_enabled = true` and `tax_confirmed_with_accountant = true`), or whether per-item tax rates (HSN/GST slabs) are needed for the prototype.
