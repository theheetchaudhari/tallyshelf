# Implementation Mapping — Reference Blueprint to Talley Shelf

> **Objective:** Define exactly how each proven pattern from `reference/` adapts into Talley Shelf's multi-business (`business_id`-isolated) architecture for a practical, secure hackathon prototype.

---

## 1. Architectural Shift: Single-Tenant Admin -> Multi-Business Workspaces

| Dimension | Reference (`Shivaay Enterprises`) | Talley Shelf Adaptation |
|---|---|---|
| **Tenancy Model** | Single deployment; global `profiles.role = 'admin'` accesses everything | Multi-business workspaces; every user has a `user_profiles` row and belongs to one or more `businesses` via `business_memberships` |
| **Authorization Gate** | `EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')` | Membership & role check per `business_id`: `is_business_member(business_id)` / `has_business_role(business_id, allowed_roles)` |
| **Business Entities** | 2 hardcoded `business_profiles` rows (`shivaay_enterprise`, `siddhi_insulation`) | User-created `businesses` rows (workspaces) with configurable `business_settings` (invoice prefix, SKU prefix, currency, tax settings, FY format) |
| **Public / `anon` Access** | `anon` can `SELECT` active unarchived `products` (column-restricted) | No `anon` access to business tables (`products`, `customers`, `invoices`, etc.); all operational data requires authentication + workspace membership |
| **Customer Directory** | Dual source: `customers` (storefront auth users) + `invoice_customers` | Single business-scoped `customers` table (`business_id`), supporting both saved billing contacts and walk-in invoice buyers without requiring `auth.users` |
| **Product Taxonomy** | Flat `products` table (no categories) | Workspace-scoped `product_categories` (`business_id`) referenced optionally by `products.category_id` |

---

## 2. Database & Domain Mapping

### 2.1 Identity, Workspaces & Settings

| Reference Component | Talley Shelf Target | Key Adaptation Rules |
|---|---|---|
| `public.profiles` (`id`, `role`) | `public.user_profiles` (`id` -> `auth.users`, `full_name`, `email`, `avatar_url`, `default_business_id` `ON DELETE SET NULL`, timestamps) | Auto-created via `AFTER INSERT ON auth.users` trigger (`handle_new_user`), replacing `handle_new_customer()`. Never stores global admin privileges. `default_business_id` FK is added after `businesses` (`ON DELETE SET NULL`) and validated against active membership. |
| `public.business_profiles` | `public.businesses` + `public.business_settings` | Remove Shivaay/Siddhi `CHECK` constraints and seed rows. `businesses` holds legal/invoice identity (`id`, `name`, `slug` unique format, `legal_name`, `tagline`, address fields, contact, `website`, `tax_id`, `pan`, `state_code`, `bank_*`, `upi_id`, `created_by`, `is_active`); `business_settings` holds operational/billing config (`business_id` unique FK, `sku_prefix`, `invoice_prefix`, `financial_year_type`, `currency_code`, `tax_enabled`, `default_tax_rate`, `default_terms`, `default_footer`). |
| *(Not in reference)* | `public.business_memberships` (`id`, `business_id`, `user_id`, `role` IN `('owner', 'admin', 'staff')`, `status` IN `('active', 'invited', 'suspended')`, timestamps) | Unique `(business_id, user_id)`. Enables workspace switching, multi-user team access, and strict tenant isolation via RLS. Managed via RPCs so users cannot self-escalate roles or remove the last active `'owner'`. |

### 2.2 Catalog & Inventory

| Reference Component | Talley Shelf Target | Key Adaptation Rules |
|---|---|---|
| *(Not in reference)* | `public.product_categories` (`id`, `business_id`, `name`, `description`, `is_active`, timestamps) | Unique `(business_id, lower(btrim(name)))`. Allows clean catalog grouping per business. |
| `public.products` + `product_sku_seq` | `public.products` (`id`, `business_id`, `category_id`, `sku`, `name`, `description`, `stock_unit`, `price`, `purchase_price`, `image_url`, `is_active`, `archived_at`, `archived_by`, timestamps) | Scope SKU uniqueness to `(business_id, sku)` instead of global `UNIQUE (sku)`. Generate SKUs per business using `business_settings.sku_prefix` (default `'SKU-'`) and a dedicated per-business counter (`sku_last_seq` on `sku_sequences` or atomic counter update inside a `SECURITY DEFINER` `BEFORE INSERT` trigger) to avoid lock contention on `business_settings`. |
| `public.inventory_balances` | `public.inventory_balances` (`id`, `business_id`, `product_id`, `quantity`, `low_stock_threshold`, timestamps) | Keep 1:1 per product (`UNIQUE (product_id)`) and enforce `business_id` parity via composite FK `(business_id, product_id) REFERENCES products(business_id, id)`. Retains `quantity >= 0`, `low_stock_threshold >= 0`, and auto-init trigger on product insert. |
| `public.inventory_movements` | `public.inventory_movements` (`id`, `business_id`, `product_id`, `product_name_snapshot`, `movement_type`, `quantity_delta`, `quantity_before`, `quantity_after`, `reason`, `client_request_id`, `created_by`, `created_at`) | Keep append-only `BEFORE UPDATE OR DELETE` trigger and math checks (`quantity_after = quantity_before + quantity_delta`). Scope idempotency strictly to `UNIQUE (business_id, client_request_id)` and verify `business_id` membership + `v_product.business_id = p_business_id` **before** idempotency lookup inside `record_inventory_movement`. |

### 2.3 Customers, Invoicing & Design Themes

| Reference Component | Talley Shelf Target | Key Adaptation Rules |
|---|---|---|
| `public.customers` + `customer_addresses` + `invoice_customers` | `public.customers` (`id`, `business_id`, `name`, `company_name`, `phone`, `email`, `billing_address`, `tax_id`, `notes`, `is_active`, `created_by`, timestamps) | Consolidates saved billing/directory contacts per `business_id`. Deduplication index scoped to `(business_id, lower(btrim(name)), normalized_phone)`. Walk-in invoice buyers do not require a `customers` row (`customer_id` nullable on `invoices`). |
| `public.invoice_themes` | `public.invoice_themes` (`id`, `business_id`, ...) | Replaces `business_profile_id` with `business_id`. Partial unique index `(business_id) WHERE is_default = true`. Drop hardcoded `/logo.png` seed; seed default theme(s) automatically when a workspace is created (using Talley Shelf palette `#002848` / `#009898`). |
| `public.invoice_sequences` | `public.invoice_sequences` (`id`, `business_id`, `financial_year`, `last_number`, `updated_at`) | Unique `(business_id, financial_year)`. Row locked `FOR UPDATE` during `issue_invoice` so invoice numbers are sequential and gap-resistant per business & FY. |
| `public.invoices` | `public.invoices` (`id`, `business_id`, `theme_id`, `customer_id`, `invoice_number`, ...) | Unique partial index `(business_id, invoice_number) WHERE invoice_number IS NOT NULL` (different businesses can both have `INV/26-27/0001`). Composite FKs `(business_id, customer_id)` and `(business_id, theme_id)` use Postgres 17 `ON DELETE SET NULL (customer_id)` / `ON DELETE SET NULL (theme_id)`. Scoped idempotency `UNIQUE (business_id, issue_request_id)` and `UNIQUE (business_id, cancel_request_id)`. |
| `public.invoice_items` | `public.invoice_items` (`id`, `business_id`, `invoice_id`, `product_id`, ...) | Includes `business_id` with composite FKs to `invoices(business_id, id)` and `products(business_id, id)`; retains `master_unit_price` vs `unit_price`, line discounts, `issue_movement_id` / `restore_movement_id`, and immutability trigger. |
| `public.invoice_payments` | `public.invoice_payments` (`id`, `business_id`, `invoice_id`, `amount`, `payment_date`, `payment_method`, `reference_number`, `notes`, `client_request_id`, `created_by`, `created_at`) | Strictly append-only; overpayment prevention (`amount_received + amount <= total_amount`); idempotent via `UNIQUE (business_id, client_request_id)`. |
| `public.invoice_audit_logs` | `public.invoice_audit_logs` (`id`, `business_id`, `invoice_id`, `action`, `actor_id`, `details`, `created_at`) | Append-only with the reference `app.invoice_draft_delete_active` exemption strictly for `draft` invoices inside `delete_invoice_draft()`. |

---

## 3. Authentication & Workspace Flow Mapping

| Reference Flow | Talley Shelf Flow (Phase 1.5) |
|---|---|
| Single `/admin/login` page | Public `/login` and `/signup` routes using Supabase Auth (`signInWithPassword`, `signUp` with `full_name` metadata) |
| No session listener beyond initial `getSession()` | Centralized `AuthProvider` / hook using `supabase.auth.getSession()` + `supabase.auth.onAuthStateChange()` for reactive session persistence across reloads and tabs |
| `profiles.role === 'admin'` gate in `AdminProtectedRoute` | `ProtectedRoute` verifies authenticated user -> loads `user_profiles` and `business_memberships` -> routes users with zero workspaces to `/onboarding/workspace` (or workspace creation modal) and users with workspaces to `/app/...` |
| Static sidebar brand ("Shivaay Enterprises") | Workspace-aware `WorkspaceProvider` holding `activeBusiness` and `memberships`, persisting active workspace selection, requiring explicit `.eq('business_id', activeBusinessId)` on every service query, and allowing workspace creation & switching |
| `AdminLayout` / `AdminSidebar` | Adapted in later phases with Talley Shelf palette (`#002848` navy, `#009898` teal, `#F88800` orange) from `reference/shared/design-system.md` |

---

## 4. Mandatory Security & Tenant Isolation Requirements

Every database migration, RPC, and storage policy in Talley Shelf must enforce these non-negotiable controls:

1. **RLS Enabled Everywhere by Default:**
   - Enable RLS explicitly (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY`) on every `public` table (do not rely on custom `CREATE EVENT TRIGGER rls_auto_enable()`, which requires superuser privileges unavailable on hosted `supabase db push`).
   - Revoke default `ALL` privileges from `PUBLIC`, `anon`, `authenticated`, and `service_role` on tables, sequences, and functions; grant only minimum required privileges (`SELECT` on ledger/financial tables, `EXECUTE` on vetted RPCs to `authenticated`).
2. **Tenant Isolation, Membership Helpers & Role Matrix:**
   - Define `SECURITY DEFINER` membership helpers (`is_business_member(p_business_id uuid)` and `has_business_role(p_business_id uuid, p_roles text[])`) with `SET search_path TO 'pg_catalog', 'public'` that require `business_memberships.status = 'active'` AND `businesses.is_active = true`.
   - Every `SELECT`, `INSERT`, `UPDATE`, and `DELETE` policy on business-owned tables must validate `business_id` membership (`auth.uid()`).
   - Direct client writes on `business_memberships` are blocked; role assignments, invitations, and ownership transfers run via RPCs enforcing the last-owner invariant.
3. **Cross-Tenant Reference Prevention & Direct-Write Guards (Anti-IDOR):**
   - Composite unique constraints `(business_id, id)` + composite foreign keys (with Postgres 17 column-list `ON DELETE SET NULL (col)` for nullable links like `invoices.customer_id` and `invoices.theme_id`) guarantee cross-tenant links fail at the DB layer.
   - Direct-write tables (`product_categories`, `products`, `customers`, `invoice_themes`) enforce `BEFORE UPDATE` immutability on `business_id` (and `products` blocks direct `INSERT`/`UPDATE` tampering on `archived_at`, `archived_by`, `is_active` outside `archive_product`). `businesses` and `business_settings` block direct DML entirely and route updates through `update_business` / `update_business_settings` RPCs.
4. **Zero Client Authority on Ledgers & Financial Documents:**
   - Direct `INSERT`/`UPDATE`/`DELETE` from `authenticated` must be blocked on `business_memberships`, `inventory_balances`, `inventory_movements`, `invoice_sequences`, `invoices`, `invoice_items`, `invoice_payments`, and `invoice_audit_logs`.
   - All stock mutations, invoice drafting/issuing/cancelling, payment recording, theme default switching, and workspace provisioning run inside `SECURITY DEFINER` RPCs (`SET search_path TO 'pg_catalog', 'public'`) that verify `auth.uid()`, active membership/role, and `business_id` ownership **before** idempotency lookups.
5. **Concurrency, Idempotency & Immutability:**
   - Retain `pg_advisory_xact_lock`, business-scoped `UNIQUE (business_id, client_request_id)` / `(business_id, issue_request_id)` / `(business_id, cancel_request_id)` idempotency, `FOR UPDATE` balance/sequence locking, `ORDER BY product_id ASC` deadlock prevention, `quantity >= 0` check constraints, and append-only / post-issuance immutability triggers.
   - Workspace creation (`create_business_workspace` RPC) atomically creates `businesses`, `business_settings`, the creator's active `'owner'` `business_memberships` row, and default `invoice_themes` in one transaction.
6. **Storage Bucket Isolation:**
   - Scope `product-images` and `invoice-assets` object paths strictly by `<business_id>/...` inside **private** buckets (`public = false`) served via signed URLs (or authenticated member read policies), preventing public exposure of tenant signatures and internal assets.
   - Validate UUID prefix via regex (`name ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/'`) before casting `split_part(name, '/', 1)::uuid` so malformed paths never trigger `22P02` SQL errors.
   - Enforce allowed MIME types (`image/jpeg`, `image/png`, `image/webp`) and `5 MB` file size limits.
7. **Secrets & Environment Hygiene:**
   - Client code uses only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` via `src/lib/supabase.js`.
   - Never expose `service_role` keys in client bundles or commit `.env.local`.
