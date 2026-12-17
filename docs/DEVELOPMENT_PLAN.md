# Talley Shelf — Development Plan

> **Scope:** Practical, security-first execution roadmap for Talley Shelf (Hackathon Prototype).
> **Stack:** React (JavaScript/JSX only, no TypeScript), Vite, Tailwind CSS v4, React Router DOM, Lucide React, Supabase (Postgres + Auth + Storage + RLS + RPCs).

---

## Phase 1 — Foundation, Database & Business Workspaces

### Part 1.1 — Reference Audit & Mapping
- **Status:** Completed (`c7567fa`).
- **Deliverables:**
  - [REFERENCE_AUDIT.md](file:///f:/tallyshelf/docs/REFERENCE_AUDIT.md) — Full audit of `reference/` migrations, auth, inventory, invoicing, design studio, and current project state.
  - [IMPLEMENTATION_MAPPING.md](file:///f:/tallyshelf/docs/IMPLEMENTATION_MAPPING.md) — Mapping of reference patterns to multi-business (`business_id`) Talley Shelf architecture and security controls.
  - [DEVELOPMENT_PLAN.md](file:///f:/tallyshelf/docs/DEVELOPMENT_PLAN.md) — Phased execution plan.
- **Commit:** `c7567fa` — `docs: audit reference implementation for Talley Shelf`

### Part 1.2 — Supabase Connection & CLI
- **Status:** Completed (`4a3a607`).
- **Summary:** `@supabase/supabase-js` and `supabase` CLI installed, `src/lib/supabase.js` configured, `supabase/` initialized and linked to hosted project, `.gitignore` updated.
- **Commit:** `4a3a607` — `chore(supabase): configure hosted project integration`

### Part 1.3 — Database Architecture Design *(Current Part — Requires Approval Before Migrations)*
- **Status:** In Progress — Architecture specification prepared for review.
- **Goal:** Design the complete multi-business relational schema before writing SQL migrations.
- **Core Tables to Model:**
  1. `user_profiles` (1:1 with `auth.users`)
  2. `businesses` (workspaces)
  3. `business_memberships` (user <-> business role mapping: `owner`, `admin`, `staff`)
  4. `business_settings` (1:1 per business: SKU prefix/counter, invoice prefix, currency, FY rules, tax config, default terms/footer)
  5. `product_categories` (per-business catalog categories)
  6. `products` (business-scoped SKU, unit, selling/purchase prices, soft-archive)
  7. `inventory_balances` (1:1 per product, `business_id`, `quantity >= 0`, `low_stock_threshold`)
  8. `inventory_movements` (append-only ledger, `business_id`, `client_request_id`)
  9. `customers` (business-scoped billing contacts, supporting saved + walk-in invoices)
  10. `invoice_themes` (per-business Design Studio themes + default theme invariant)
  11. `invoice_sequences` (per-business, per-FY atomic sequence)
  12. `invoices` (draft/issued/cancelled lifecycle, frozen snapshots, payment totals)
  13. `invoice_items` (line snapshots, price overrides, movement links)
  14. `invoice_payments` (append-only payment ledger)
  15. `invoice_audit_logs` (append-only audit trail with draft-delete exception)
- **Deliverable:** `docs/DATABASE_ARCHITECTURE.md` with Mermaid ER diagram, constraints, indexes, composite foreign keys, RLS policy matrix, and RPC specifications.
- **Gate:** Wait for design review and approval before creating or running migrations.
- **Commit:** `docs: design Talley Shelf database architecture`

### Part 1.4 — Database Migrations & Security Implementation
- **Goal:** Translate approved architecture into ordered, idempotent Supabase migrations in `supabase/migrations/`.
- **Tasks:**
  - Create ordered migrations: extensions/helpers -> core identity & workspaces -> catalog & inventory -> customers, themes & invoicing -> storage buckets & policies.
  - Enforce RLS on all tables using `business_id` membership helpers.
  - Implement hardened `SECURITY DEFINER` RPCs (`create_business_workspace`, `update_business`, `update_business_settings`, `record_inventory_movement`, `update_low_stock_threshold`, `archive_product`, `save_invoice_draft`, `issue_invoice`, `record_invoice_payment`, `cancel_invoice`, `delete_invoice_draft`, `set_default_invoice_theme`).
  - Apply migrations to the linked hosted Supabase project (`supabase db push`).
  - Verify tenant isolation (User A cannot read/mutate Business B rows or cross-link IDs), append-only triggers, negative-stock prevention, and sequence atomicity.
- **Commit:** `feat(database): establish secure business schema`

### Part 1.5 — Authentication & Business Workspaces
- **Goal:** Implement user authentication and multi-business workspace switching in the React app.
- **Tasks:**
  - Build `AuthContext` (`getSession`, `onAuthStateChange`, sign-up, login, logout, `user_profiles` fetch/update).
  - Build `WorkspaceContext` (fetch `business_memberships` + `businesses`, active workspace state, `createWorkspace` via RPC, workspace switcher).
  - Implement `/login`, `/signup`, `/onboarding/workspace` (or workspace creation flow), and `ProtectedRoute` / `WorkspaceRoute` guards.
  - Provide minimal verified authenticated workspace shell route (`/app` / `/dashboard`) confirming tenant-scoped session, profile, and workspace isolation without building Phase 2/3 inventory or invoice UIs yet.
- **Verification:** End-to-end test of registration, login, logout, session persistence across reload, workspace creation, and cross-tenant isolation, plus `npm run build`.
- **Commit:** `feat(auth): implement business authentication and workspaces`
- **Phase 1 Completion:** Final verification across all Phase 1 criteria, then push Phase 1 commits to `origin/main`.

---

## Upcoming Phases *(Out of Scope for Phase 1 — Preview Only)*

### Phase 2 — Product Catalog & Inventory Engine
- Category management (`product_categories`), Product CRUD + soft-archiving (`products`), WebP image uploads scoped by `<business_id>/`, Inventory dashboard with KPI valuation cards, Stock-In & Adjustment modals with client idempotency, low-stock threshold updates, and paginated Stock History.

### Phase 3 — Standalone Invoicing, Payments & Design Studio
- Customer directory (`customers`), Business profile & settings management (`businesses`, `business_settings`), Invoice Dashboard & monthly summaries, Invoice Editor (saved/walk-in customers, price overrides, discounts), Draft/Issue/Cancel/Payment workflows, Invoice Design Studio, and A4 Print/PDF sheet (`InvoiceA4Preview`).

### Phase 4 — Final Integration, Polish & Demo Readiness
- Navigation polish, cross-module dashboard metrics, responsive QA (`375px` / `768px` / `1280px`), security audit, and final production build verification.

---

## Engineering & Repository Rules

- **Language:** JavaScript and JSX only (no TypeScript).
- **Infrastructure:** Hosted Supabase only for this phase (no Docker, no AWS).
- **Dependencies:** Keep packages minimal; avoid unnecessary libraries (`framer-motion` from `reference/` is deferred unless explicitly needed in Phase 2/3).
- **Isolation:** Do not modify `reference/`, do not execute Shivaay Enterprises migrations, and do not copy production data.
- **Git Discipline:** One meaningful commit per completed part; never commit `.env.local` or secrets; keep `/reference/` git-ignored; push only when Phase 1 is complete.
