# Reference Implementation Audit — Talley Shelf

> **Purpose:** Audit the extracted `reference/` package (sourced from the Shivaay Enterprises application) and the current `tallyshelf` repository state before designing Talley Shelf's multi-business database architecture and authentication system.
>
> **Originality & Boundary Notice:** The files in `reference/` are read-only technical blueprints. Talley Shelf will **not** reuse Shivaay Enterprises migrations, production data, or single-tenant assumptions. All Talley Shelf schemas, RLS policies, RPCs, and frontend modules will be newly authored for multi-business workspace isolation.

---

## 1. Current Talley Shelf Project State

Inspected workspace root `f:\tallyshelf`:

| Area | Current State | Notes |
|---|---|---|
| **Frontend Stack** | React `19.3.1`, Vite `8.4.4`, Tailwind CSS `v4.3.5` (`@tailwindcss/vite`), React Router DOM `7.18.8`, Lucide React `1.94.0` | Plain JavaScript/JSX (`"type": "module"`, no TypeScript). `framer-motion` is not yet installed (present in `reference/dependencies/dependencies.json`). |
| **Supabase Integration** | `@supabase/supabase-js` `2.120.1`, `supabase` CLI `3.7.0` (devDependency), `src/lib/supabase.js`, `supabase/config.jsonc` (`project_id: "tallyshelf"`, Postgres 17) | Linked project metadata exists under `supabase/.temp/`. `supabase/migrations/` is currently empty. |
| **Routing & Pages** | `src/App.jsx` renders `/` -> `src/pages/WelcomePage.jsx` with catch-all redirect to `/` | Placeholder foundation landing page; no auth routes, workspace routes, or protected layouts exist yet. |
| **Directories** | `src/{assets,components,hooks,layouts,lib,pages,services,utils}`, `docs/`, `infrastructure/`, `supabase/` | Most `src/` subdirectories are empty scaffolds ready for Phase 1.5+. |
| **Git & Ignore Rules** | Baseline `07224c6`, Part 1.1 `c7567fa`, Part 1.2 `4a3a607`; `.gitignore` excludes `node_modules/`, `dist/`, `.env`, `.env.*` (except `.env.example`), `/reference/`, `supabase/.temp/`, `supabase/.branches/`, `*.local` | `.env.local` and `reference/` are verified ignored; `supabase/migrations/` is empty pending Part 1.3 approval. |

---

## 2. Reference Package Audit (`reference/`)

The `reference/` directory contains extracted SQL migrations, service modules, React admin pages, shared shell components, a Tailwind v4 / A4 print stylesheet, a design system guide, and two engineering skills (`inventory-management` and `standalone-invoice-management`).

### 2.1 Reference Database Migration Chain (`reference/database/`)

| Order | Migration File | Primary Objects Defined | Key Characteristics |
|---|---|---|---|
| 1 | `20260908174355_production_baseline.sql` | `public.products`, `public.profiles`, `rls_auto_enable()` event trigger (`ensure_rls`), storage policies for `product-images` | Revokes default `PUBLIC`/role grants via `ALTER DEFAULT PRIVILEGES`; restricts `profiles.role` via `CHECK (role = 'admin')`; grants `anon` `SELECT` on `products`. |
| 2 | `20260908190613_create_customers_table.sql` | `public.customers`, `public.set_updated_at()` | Public storefront customer table keyed 1:1 on `auth.users(id)` with self-access RLS. |
| 3 | `20260909000000_create_customer_profile_trigger.sql` | `public.handle_new_customer()`, `trg_on_auth_user_created` on `auth.users` | Auto-creates a `customers` row on auth signup without blocking registration on error; does **not** create `profiles` rows. |
| 4 | `20260909010000_create_customer_addresses_table.sql` | `public.customer_addresses` | One delivery address per storefront customer (`UNIQUE (customer_id)`). |
| 5 | `20260909020000_fix_authenticated_grants.sql` | Table grants | Adds `UPDATE` on `customers` and `INSERT, UPDATE` on `customer_addresses` for `authenticated`. |
| 6 | `20260909030000_admin_customer_access.sql` | Admin `SELECT` RLS policies | Allows `profiles.role = 'admin'` users to view all `customers` and `customer_addresses`. |
| 7 | `20261210000000_inventory_foundation.sql` | `product_sku_seq`, `generate_product_sku()`, `assign_product_sku()`, `inventory_balances`, `handle_new_product_inventory()`, `inventory_movements`, `prevent_inventory_movement_mutation()`, RPCs `record_inventory_movement` (4-arg), `update_low_stock_threshold`, `archive_product` | Single-warehouse 1:1 balance projection; append-only ledger protected by trigger + missing write grants; `SHV-0001` SKU auto-generation; `FOR SHARE` / `FOR UPDATE` row locking. |
| 8 | `20261210120000_add_product_purchase_price.sql` | `products.purchase_price` (`numeric(12,2)`) | Nullable cost price (`>= 0`) so unconfigured cost is never coerced to `0`. |
| 9 | `20261210183000_inventory_movement_idempotency.sql` | `inventory_movements.client_request_id` (`UNIQUE`), 5-arg `record_inventory_movement` | Adds `pg_advisory_xact_lock` + payload equality check for idempotent retries (`23505` on payload conflict). |
| 10 | `20261217000000_invoice_management_v1.sql` | `invoice-assets` bucket, `business_profiles`, `invoice_themes`, `invoice_customers`, `invoice_sequences`, `get_indian_financial_year()`, `invoices`, `invoice_items`, `invoice_payments`, `invoice_audit_logs`, immutability triggers, and 7 invoice RPCs | Integrates `'invoice_sale'` & `'invoice_cancellation'` into `record_inventory_movement` gated by `app.invoice_rpc_active`; freezes `business_snapshot` & `theme_snapshot` at issuance; deterministic `ORDER BY product_id ASC` lock order. |
| 11 | `20261217062551_restrict_public_products_columns.sql` | Column-level `SELECT` grant & `anon` RLS on `products` | Hides `purchase_price`, `sku`, `stock_unit`, `archived_by`, `updated_at` from `anon`; filters `anon` reads to `is_active = true AND archived_at IS NULL`. |
| 12 | `20261217080000_audit_fixes.sql` | `product-images` bucket creation, updated `prevent_invoice_ledger_mutation()`, `delete_invoice_draft()`, `invoice_themes` typography/position columns, updated `issue_invoice()` | Fixes draft deletion with `app.invoice_draft_delete_active` flag (verifying parent `status = 'draft'`); adds `font_family`, `logo_position`, `signature_position` to theme & snapshot. |

### 2.2 Reference Authentication & Access Control (`reference/shared/`)

1. **Client Setup (`reference/shared/supabase.js`):** Exports an authenticated `supabase` client and a stateless `publicSupabase` client (`persistSession: false`) for public storefront queries.
2. **Admin Auth Flow (`AdminLogin.jsx`, `AdminProtectedRoute.jsx`, `AdminSidebar.jsx`):**
   - Email/password login via `supabase.auth.signInWithPassword`.
   - No self-service admin registration, no workspace creation, and no workspace switcher.
   - `AdminProtectedRoute` calls `supabase.auth.getSession()` once on mount (without an `onAuthStateChange` listener or `getUser()` re-validation) and queries `public.profiles` for `role === 'admin'`.
   - Logout calls `supabase.auth.signOut()` and redirects to `/admin/login`.
3. **Database Role Model:**
   - `profiles` holds a single global role (`'admin'`), meaning **every authenticated admin has unrestricted access to every row in every table** across the entire database.
   - `customers` is tied to `auth.users(id)` for a B2C e-commerce storefront, separate from `invoice_customers` (walk-in / manual B2B contacts).

### 2.3 Reference Inventory & Stock Patterns (`reference/inventory/`, `reference/stock-management/`)

- **Separation of State & History:** `inventory_balances` holds mutable current stock (`quantity >= 0`, `low_stock_threshold >= 0`), while `inventory_movements` is a strictly append-only audit log recording `product_name_snapshot`, `quantity_before`, `quantity_after`, `quantity_delta`, `reason`, `client_request_id`, and `created_by`.
- **Concurrency & Idempotency:**
  - Server-side: `pg_advisory_xact_lock` on `client_request_id`, `UNIQUE (client_request_id)`, `FOR SHARE` on `products` (rejecting archived items), `FOR UPDATE` on `inventory_balances`, and negative-stock rejection (`22003`).
  - Client-side (`StockInModal.jsx`, `StockAdjustmentModal.jsx`): synchronous `useRef` submit guard paired with a stable per-action UUID `clientRequestIdRef`.
- **Valuation Discipline (`inventoryMetrics.js`):** Preserves `null` for missing `purchase_price` or `price` so unconfigured costs never fabricate 100% gross margin, and never sums quantities across heterogeneous `stock_unit` values.
- **Media Pipeline (`AdminProducts.jsx`):** Client-side canvas WebP compression (`1200px` max, `0.8` quality), MIME/size checks, `product-images` bucket upload, and soft-archiving via `archive_product(p_product_id)` instead of hard delete.

### 2.4 Reference Invoicing & Design Studio Patterns (`reference/invoices/`, `reference/invoice-design/`)

- **Lifecycle State Machine:** `draft` -> `issued` -> `cancelled`.
  - Drafts (`save_invoice_draft`) compute all line/overall discounts and totals authoritatively on the server without touching stock or sequences. Deleting a draft (`delete_invoice_draft`) cleans up items and draft audit logs safely via `app.invoice_draft_delete_active`.
  - Issuance (`issue_invoice`) locks the invoice, business profile, and `(business_profile_id, financial_year)` sequence row `FOR UPDATE`, deducts stock in `product_id ASC` order (preventing deadlocks), generates `<PREFIX>/<FY>/<0001>`, and freezes `business_snapshot` and `theme_snapshot`.
  - Payments (`record_invoice_payment`) append to `invoice_payments`, reject overpayments (`amount_received + amount > total_amount`), and update `payment_status` (`unpaid` / `partial` / `paid`).
  - Cancellation (`cancel_invoice`) requires non-blank reason + explicit restore confirmation and restores stock via `invoice_cancellation` movements even if a product was subsequently archived.
- **Immutability Enforcement:** Triggers (`enforce_invoice_immutability`, `enforce_invoice_items_immutability`, `prevent_invoice_ledger_mutation`) block direct table tampering outside trusted `SECURITY DEFINER` RPCs.
- **Calculation & Shared UI Utilities (`invoiceCalculations.js`, `shared/CustomSelect.jsx`, `shared/CustomDatePicker.jsx`):** Deterministic money rounding (`roundMoney`), line/overall discount calculation, dashboard KPI aggregation, monthly sales summaries, theme presets, and custom dropdown/date picker controls.
- **Print/PDF Output (`shared/index.css`, `InvoiceA4Preview.jsx`):** Browser-native `window.print()` with `@page { size: A4 portrait; }`, `ResizeObserver` viewport scaling reset in `@media print`, and `thead` repeat across pages.

---

## 3. Shivaay-Specific Limitations & Gaps Identified

The reference implementation cannot be copied directly into Talley Shelf because of the following single-tenant and domain-specific constraints:

1. **No Multi-Tenant Isolation (`business_id`):** `products`, `inventory_balances`, `inventory_movements`, `invoice_customers`, `invoices`, `invoice_items`, `invoice_payments`, and `invoice_audit_logs` have no tenant/workspace foreign key. Any `profiles.role = 'admin'` user can read and mutate all data across all businesses.
2. **Hardcoded Legal Entities:** `business_profiles` enforces `CHECK (code IN ('shivaay_enterprise', 'siddhi_insulation'))`, hardcodes a `shivaay_enterprise` GST constraint, and pre-seeds Shivaay/Siddhi addresses, websites, and `/logo.png` asset paths.
3. **Global SKU Sequence & Hardcoded Prefix:** `product_sku_seq` and `generate_product_sku()` are global and hardcode `'SHV-'`, whereas each Talley Shelf workspace needs independent SKU sequencing and configurable prefixes.
4. **No Self-Serve Sign-Up or Workspace Onboarding:** Reference assumes an out-of-band seeded admin in `profiles`. Talley Shelf requires user registration, `user_profiles`, business workspace creation, and `business_memberships`.
5. **E-Commerce Storefront Couplings:** Reference includes `anon` catalog access on `products` and storefront `customers` / `customer_addresses` auth triggers tied to `auth.users`. Talley Shelf is a multi-business operations platform where customer directories belong to each business workspace (`business_id`), not global storefront auth accounts.
6. **Missing Product Categories & Business Settings Separation:** Reference `products` has no category taxonomy (`product_categories`), and `business_profiles` mixes legal/invoice identity with operational preferences that belong in dedicated `business_settings` or clean workspace configuration.
7. **Hardcoded Tax Lock & Indian FY Assumption:** Reference forces `tax_amount = 0` via hardcoded entity checks (`gst_enabled = false`) and enforces a two-digit Indian Apr–Mar financial year (`get_indian_financial_year()`, `CHECK (financial_year ~ '^[0-9]{2}-[0-9]{2}$')`). Talley Shelf should generalize business tax/currency/FY settings cleanly without Shivaay-specific rules.
8. **Auth Session & Lifecycle Hardening Needed:** Reference `AdminProtectedRoute` checks `getSession()` once on mount without subscribing to `supabase.auth.onAuthStateChange`, which can leave stale UI state on token expiry or multi-tab sign-out.
9. **Missing Automated Verification:** Reference has no test suite (`package.json` only has `lint` and `build`). Talley Shelf needs explicit SQL/integration verification for RLS tenant isolation, auth, and transactional invariants.
