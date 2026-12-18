<div align="center">
  <img src="./public/logo.svg" alt="Talley Shelf Logo" width="96" height="96" />

  <h1>Talley Shelf</h1>
  <p><strong>You run the business. We keep it in order.</strong></p>

  <p>
    An inventory and invoice management platform designed to help small businesses manage products, stock, customers, sales and payments from one place.
  </p>

  <p>
    <img src="https://img.shields.io/badge/React-19.3.1-61DAFB?logo=react&logoColor=white" alt="React 19.3.1" />
    <img src="https://img.shields.io/badge/Vite-8.4.4-646CFF?logo=vite&logoColor=white" alt="Vite 8.4.4" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-4.3.5-06B6D4?logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4.3.5" />
    <img src="https://img.shields.io/badge/Supabase-PostgreSQL_17-3ECF8E?logo=supabase&logoColor=white" alt="Supabase PostgreSQL 17" />
    <img src="https://img.shields.io/badge/AWS_Cedar_WASM-4.16.0-FF9900?logo=amazonaws&logoColor=white" alt="AWS Cedar WASM 4.16.0" />
    <img src="https://img.shields.io/badge/License-Apache_2.0-blue" alt="License Apache 2.0" />
  </p>
</div>

---

## Table of Contents

1. [Overview](#overview)
2. [Problem Statement & Solution](#problem-statement--solution)
3. [Key Features](#key-features)
4. [Screenshots & Product Demonstrations](#screenshots--product-demonstrations)
5. [Technology Stack](#technology-stack)
6. [System Architecture](#system-architecture)
7. [Application Workflow](#application-workflow)
8. [AWS Cedar Integration](#aws-cedar-integration)
9. [Project Structure](#project-structure)
10. [Prerequisites](#prerequisites)
11. [Local Installation & Setup](#local-installation--setup)
12. [Environment Variables](#environment-variables)
13. [Supabase Configuration & Database Migrations](#supabase-configuration--database-migrations)
14. [Available npm Scripts](#available-npm-scripts)
15. [Demo Instructions](#demo-instructions)
16. [Testing](#testing)
17. [Security Considerations](#security-considerations)
18. [Deployment Instructions](#deployment-instructions)
19. [Roadmap](#roadmap)
20. [Contributing](#contributing)
21. [License](#license)
22. [Acknowledgements](#acknowledgements)

---

## Overview

**Talley Shelf** (`tallyshelf` / **TallyShelf**) is a multi-tenant web application built for small businesses, retailers, traders, and growing enterprises. It brings together business workspace management, product cataloging, real-time stock tracking, customer directories, standalone invoicing, payment recording, and A4 PDF invoice design in a single unified workspace.

The application pairs a **React + Vite + Tailwind CSS v4** frontend with a **Supabase (PostgreSQL 17)** backend enforced by **Row-Level Security (RLS)**, composite foreign keys, and hardened `SECURITY DEFINER` RPCs. Alongside the production application, Talley Shelf includes an **isolated interactive demo** (`/demo`) and a browser-side **AWS Cedar WASM Authorization Playground** (`/demo/authorization`) that demonstrates multi-tenant policy evaluation without touching live production data.

---

## Problem Statement & Solution

### The Problem
Small businesses and independent traders often juggle spreadsheets, paper ledgers, and disconnected billing tools:
- **Inventory drift:** Stock levels are updated manually after sales, leading to overselling, negative balances, or missed reorders.
- **Unlinked billing & stock:** Creating an invoice does not automatically deduct inventory or restore stock when an invoice is cancelled.
- **Inconsistent records:** Editing product prices or business details retroactively alters historical invoices instead of preserving immutable point-in-time snapshots.
- **Multi-business friction:** Owners managing more than one store or trading entity lack clean tenant isolation and role-based access control.

### The Solution
Talley Shelf solves these problems in one structured platform:
- **Atomic stock & invoice engine:** Issuing an invoice atomically locks and deducts `inventory_balances`, writes append-only `inventory_movements`, and assigns a conflict-free financial-year invoice number (`invoice_sequences`). Cancelling an issued invoice restores stock via a compensating movement.
- **Immutable snapshots & ledgers:** Issued invoices freeze `business_snapshot`, `theme_snapshot`, and line-item pricing (`master_unit_price` vs. overridden `unit_price`), while `inventory_movements`, `invoice_payments`, and `invoice_audit_logs` are append-only.
- **Multi-business tenant isolation:** Users can belong to multiple workspaces (`businesses`) with `owner`, `admin`, or `staff` roles, isolated at the database level via `business_id` RLS policies and composite foreign keys.

---

## Key Features

- **Multi-Business Workspaces & RBAC:** Create and switch between business workspaces (`/onboarding/workspace`, `/app/settings`) with `owner`, `admin`, and `staff` membership roles.
- **Product Catalog & Categories:** Manage business-scoped SKUs (`sku_sequences`), categories (`product_categories`), fractional `numeric(12,3)` stock quantities, purchase/selling prices, soft archiving, and WebP product image uploads (`/app/products`).
- **Inventory & Stock Ledger:** Monitor stock valuation KPIs, low-stock thresholds, Stock-In, and Stock Adjustments with client-side idempotency (`client_request_id`) and paginated movement history (`/app/inventory`, `/app/stock-history`).
- **Customer Directory & Walk-In Billing:** Save recurring billing contacts (`/app/customers`) for quick autofill or create walk-in invoices without requiring a saved customer record.
- **Standalone Invoicing & Payment Tracking:** Create drafts, apply per-line price overrides and item/overall discounts, issue invoices with atomic stock deduction, record partial or full payments, and cancel invoices with automatic stock restoration (`/app/invoices`, `/app/invoices/new`, `/app/invoices/:id/edit`, `/app/invoices/:id`).
- **Invoice Design Studio & A4 PDF Export:** Customize A4 invoice themes (accent color, header layout, logo/signature/stamp assets, terms, footer) and export multi-page A4 PDFs directly in the browser (`/app/design-studio`).
- **Interactive Demo & Cedar Playground:** Explore a complete fictional workspace (*Greenfield Supplies*) and test AWS Cedar WASM multi-tenant authorization policies at `/demo` and `/demo/authorization` with zero backend credentials required.

---

## Screenshots & Product Demonstrations

### Brand Asset
| Asset | Preview | Location |
|---|---|---|
| Official Logo (SVG) | <img src="./public/logo.svg" alt="TallyShelf Logo" width="48" /> | [`public/logo.svg`](./public/logo.svg) |
| Official Logo (PNG) | — | [`public/logo.png`](./public/logo.png) |

### Interactive Demonstrations (Available in App)
- **Hero Product Walkthrough (`/`):** A 9-step deterministic interactive preview on the home page demonstrating stock updates, customer selection, invoice creation, and theme styling.
- **Full Interactive Demo (`/demo`):** A sandboxed multi-page workspace preloaded with fictional *Greenfield Supplies* seed data.

### UI Screenshots (TODO)
> [!NOTE]
> No static UI screenshot files are currently committed to the repository. Once captured, place PNG/WebP screenshots in `docs/screenshots/` and link them below:

- [ ] Dashboard & KPI Overview (`/app`)
- [ ] Inventory & Stock Movement History (`/app/inventory`, `/app/stock-history`)
- [ ] Invoice Editor & A4 Preview (`/app/invoices/new`, `/app/invoices/:id`)
- [ ] Invoice Design Studio (`/app/design-studio`)
- [ ] AWS Cedar Authorization Playground (`/demo/authorization`)

---

## Technology Stack

| Layer | Technology | Version (from `package.json` / config) | Purpose |
|---|---|---|---|
| **UI Framework** | React & React DOM | `^19.3.1` | Component-based UI (JavaScript/JSX) |
| **Build Tool** | Vite | `^8.4.4` | Fast dev server & production bundler |
| **Styling** | Tailwind CSS (`@tailwindcss/vite`) | `^4.3.5` | Utility-first styling |
| **Routing** | React Router DOM | `^7.18.8` | Public, demo, auth, and `/app` routes |
| **Icons & Motion** | Lucide React / Framer Motion | `^1.94.0` / `^15.0.3` | UI iconography and animations |
| **Backend & DB** | Supabase (`@supabase/supabase-js`) | `^2.120.1` | Auth, PostgreSQL 17, RLS, RPCs, Storage |
| **CLI & Migrations** | Supabase CLI (`supabase`) | `^3.7.0` | Schema migrations and project linking |
| **Policy Engine** | `@cedar-policy/cedar-wasm` | `^4.16.0` | Browser/Node Cedar WASM evaluation |
| **WASM Bundling** | `vite-plugin-wasm` / `vite-plugin-top-level-await` | `^3.6.0` / `^1.6.0` | Loading Cedar `.wasm` in Vite |

---

## System Architecture

Talley Shelf separates the **production application** (backed by Supabase Auth, PostgreSQL 17 with RLS, and private Storage buckets) from the **isolated demo & educational Cedar playground** (running entirely in the browser with fictional seed data).

```mermaid
flowchart TB
    User["User Browser"]

    subgraph Frontend["React + Vite Frontend"]
        direction TB
        Public["Public & Auth Routes<br/>(/, /login, /signup, /onboarding/workspace)"]
        AppUI["Production App Shell (/app/*)<br/>AuthContext + WorkspaceContext + Services"]
        DemoUI["Isolated Demo (/demo/*)<br/>DemoContext + Fictional Seed Data"]
        CedarPG["Cedar Playground (/demo/authorization)<br/>@cedar-policy/cedar-wasm"]
    end

    subgraph Supabase["Supabase Production Backend"]
        direction TB
        Auth["Supabase Auth (JWT)"]
        DB["PostgreSQL 17 + RLS + SECURITY DEFINER RPCs<br/>(16 RLS-Protected Tables)"]
        Storage["Supabase Storage (Private Buckets)<br/>product-images & invoice-assets"]
    end

    User --> Public
    User --> AppUI
    User --> DemoUI
    DemoUI --> CedarPG

    Public --> Auth
    AppUI --> Auth
    AppUI --> DB
    AppUI --> Storage
```

---

## Application Workflow

The diagram below illustrates the core inventory and invoicing lifecycle in the production application:

```mermaid
flowchart LR
    P["1. Product Catalog<br/>Create product & auto-assign SKU"] --> S["2. Stock Updates<br/>Stock-In / Adjustment via RPC<br/>(Appends inventory_movements)"]
    S --> C["3. Customer Selection<br/>Choose saved customer or walk-in"]
    C --> D["4. Save Draft Invoice<br/>save_invoice_draft RPC<br/>(Price overrides & discounts)"]
    D --> I["5. Issue Invoice<br/>issue_invoice RPC<br/>(Assigns FY number, freezes snapshots)"]
    I --> Deduct["6. Automatic Stock Deduction<br/>Updates inventory_balances<br/>& writes invoice_sale movement"]
    Deduct --> Pay["7. Payment Tracking<br/>record_invoice_payment RPC<br/>(Partial or full payments)"]
    I -.->|"If cancelled"| Cancel["cancel_invoice RPC<br/>(Restores stock via invoice_cancellation)"]
```

---

## AWS Cedar Integration

### Why AWS Cedar Is Included
Talley Shelf includes an interactive **Cedar Authorization Playground** at `/demo/authorization` to demonstrate fine-grained, declarative, multi-tenant authorization policies alongside the database's Row-Level Security model.

### What `@cedar-policy/cedar-wasm` Does
[`src/demo/authorization/cedarEvaluator.js`](./src/demo/authorization/cedarEvaluator.js) wraps `@cedar-policy/cedar-wasm` (loading the WebAssembly binary in the browser via Vite and the Node.js entry in `node --test`). It provides:
- `validateCedarConfiguration()`: Parses and strictly validates the Cedar schema (`CEDAR_SCHEMA`), static policies (`CEDAR_POLICY_SET`), and entities (`createCedarSeedEntities()`).
- `evaluateAuthorization()`: Normalizes `principal`, `action`, and `resource` entity UIDs and calls Cedar's `isAuthorized()` engine to return `ALLOW` or `DENY` along with matching policy IDs (`reason`) and diagnostics.

### How Cedar Evaluates Policies
1. **Schema (`src/demo/authorization/cedarSchema.js`):** Defines the `TallyShelf` namespace with entity types `Business`, `User`, `Invoice`, and `InventoryItem`, plus actions `viewInvoice` and `adjustStock`.
2. **Policies (`src/demo/authorization/cedarPolicies.js`):** Defines two static `permit` rules (`allow-own-business-view-invoice` and `allow-own-business-adjust-stock`) requiring `principal.business == resource.business && resource.business.isActive`.
3. **Default-Deny Semantics:** Any request that does not satisfy a `permit` policy—such as cross-business access or an inactive business—evaluates to `DENY`.

### Authorization Workflow Diagram

```mermaid
flowchart LR
    Input["Simulated Request<br/>Principal (User) + Action + Resource"] --> Norm["Normalize Entity UIDs<br/>(TallyShelf::User / Action / Resource)"]
    Norm --> Engine["Cedar WASM Engine<br/>isAuthorized()"]
    Schema["CEDAR_SCHEMA<br/>& Seed Entities"] --> Engine
    Policies["CEDAR_POLICY_SET<br/>(permit when same active business)"] --> Engine
    Engine -->|"Matches permit rule"| Allow["ALLOW<br/>+ Policy ID in reason[]"]
    Engine -->|"No matching permit"| Deny["DENY<br/>(Default-deny)"]
```

### The Four Demonstration Scenarios
In [`src/demo/pages/DemoAuthorizationPage.jsx`](./src/demo/pages/DemoAuthorizationPage.jsx) (using fictional entities for *Greenfield Supplies* `business-a` and *Horizon Traders* `business-b`):

| # | Scenario | Principal | Action | Resource | Expected Decision |
|---|---|---|---|---|---|
| 1 | Same-Tenant Invoice | `User A` (Greenfield) | `viewInvoice` | `GS-INV-101` (Business A) | `ALLOW` |
| 2 | Cross-Tenant Invoice | `User A` (Greenfield) | `viewInvoice` | `HT-INV-201` (Business B) | `DENY` |
| 3 | Horizon Tenant Invoice | `User B` (Horizon) | `viewInvoice` | `HT-INV-201` (Business B) | `ALLOW` |
| 4 | Cross-Tenant Stock | `User A` (Greenfield) | `adjustStock` | `HT-001` (Business B) | `DENY` |

### Isolation & Production Security Boundary
> [!IMPORTANT]
> **Educational Playground vs. Production Security:**
> - **Isolated Playground:** The Cedar playground operates exclusively on in-memory fictional entities (`src/demo/authorization/cedarSeedEntities.js`). It never queries or mutates production Supabase tables.
> - **Production Security Boundary:** Browser-side Cedar evaluation **does not** enforce production security. All production tenant isolation, role checks (`owner`, `admin`, `staff`), and data access controls are enforced server-side by **Supabase PostgreSQL Row-Level Security (RLS)**, composite foreign keys, and `SECURITY DEFINER` RPCs.

---

## Project Structure

```text
tallyshelf/
├── public/
│   ├── logo.png                          # Brand logo (PNG)
│   └── logo.svg                          # Brand logo (SVG)
├── src/
│   ├── components/
│   │   ├── auth/                         # ProtectedRoute & PublicOnlyRoute
│   │   ├── customers/                    # CustomerFormModal
│   │   ├── inventory/                    # Product, Category, Stock-In, Adjustment, Threshold modals
│   │   ├── invoices/                     # InvoiceA4Preview, RecordPaymentModal, CancelInvoiceModal
│   │   └── public/                       # Public navbar, footer, hero demo, showcase sections
│   ├── contexts/
│   │   ├── AuthContext.jsx               # Supabase session & user_profiles state
│   │   └── WorkspaceContext.jsx          # Active business workspace & membership state
│   ├── demo/
│   │   ├── authorization/                # Cedar WASM evaluator, schema, policies, seed entities
│   │   ├── pages/                        # 8 isolated /demo/* pages
│   │   ├── DemoContext.jsx               # In-memory demo state
│   │   ├── DemoLayout.jsx                # Demo shell & navigation
│   │   └── demoSeedData.js               # Fictional Greenfield Supplies seed data
│   ├── layouts/
│   │   └── AppShell.jsx                  # Authenticated /app/* shell & workspace switcher
│   ├── lib/
│   │   └── supabase.js                   # Supabase client (reads VITE_SUPABASE_URL & ANON_KEY)
│   ├── pages/                            # Public, Auth, Onboarding, and /app/* pages
│   ├── services/                         # Supabase RPC & query wrappers (workspace, inventory, invoice, etc.)
│   ├── utils/                            # Formatting, numeric(12,3) math, PDF export, image compression
│   ├── App.jsx                           # Application router
│   ├── index.css                         # Global Tailwind v4 styles
│   └── main.jsx                          # React entry point
├── supabase/
│   ├── migrations/
│   │   ├── 20261218000100_core_identity_workspaces.sql
│   │   ├── 20261218000200_catalog_and_inventory.sql
│   │   ├── 20261218000300_customers_themes_invoicing.sql
│   │   └── 20261218000400_storage_buckets_and_policies.sql
│   ├── config.jsonc                      # Local Supabase configuration (PostgreSQL 17)
│   └── README.md
├── tests/                                # Node test suite (*.test.mjs) & SQL/isolation checks
├── docs/                                 # Architecture, development plan, and audit docs
├── .env.example                          # Environment variable template
├── index.html                            # HTML entry point & metadata
├── package.json                          # Dependencies and npm scripts
├── vercel.json                           # Vercel SPA rewrite configuration
└── vite.config.js                        # Vite + React + Tailwind v4 + WASM config
```

---

## Prerequisites

- **Node.js:** v20+ recommended (verified on `v24.13.1` with `npm 11.8.0`).
- **Git:** For cloning the repository.
- **Supabase Account & CLI:** Required only if connecting to a hosted Supabase project or running migrations (`supabase` `^3.7.0` is included in `devDependencies`). Note: The `/demo/*` routes do not make Supabase API calls at runtime, though `src/lib/supabase.js` validates that `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are non-empty at startup.

---

## Local Installation & Setup

All commands below are compatible with **Windows PowerShell**:

1. **Clone the repository**
   ```powershell
   git clone <repository-url>
   cd tallyshelf
   ```

2. **Install dependencies**
   ```powershell
   npm install
   ```

3. **Configure environment variables**
   Copy `.env.example` to `.env.local` and fill in your Supabase project URL and anon key:
   ```powershell
   Copy-Item .env.example .env.local
   ```

4. **Start the development server**
   ```powershell
   npm run dev
   ```
   Vite will print the local URL (typically `http://localhost:5173`).

5. **Run the test suite**
   ```powershell
   node --test tests/*.test.mjs
   ```

6. **Create a production build**
   ```powershell
   npm run build
   ```
   The compiled output is written to `dist/`.

---

## Environment Variables

Defined in [`.env.example`](./.env.example):

| Variable | Required | Description |
|---|---|---|
| `VITE_SUPABASE_URL` | Yes | Your Supabase project URL (e.g., `https://<project-ref>.supabase.co`) |
| `VITE_SUPABASE_ANON_KEY` | Yes | Your Supabase project anonymous/public API key |

> [!CAUTION]
> Never commit `.env.local` or any service-role keys to version control. `.gitignore` excludes `.env`, `.env.*` (except `!.env.example`), and `*.local`.

---

## Supabase Configuration & Database Migrations

Talley Shelf targets **PostgreSQL 17** on Supabase (`supabase/config.jsonc`) with four ordered migrations in `supabase/migrations/`:

1. `20261218000100_core_identity_workspaces.sql` — `user_profiles`, `businesses`, `business_memberships`, `business_settings`, `sku_sequences`, membership helper functions (`is_business_member`, `has_business_role`), and workspace RPCs.
2. `20261218000200_catalog_and_inventory.sql` — `product_categories`, `products`, `inventory_balances`, `inventory_movements`, SKU assignment triggers, and stock RPCs (`record_inventory_movement`, `update_low_stock_threshold`, `archive_product`).
3. `20261218000300_customers_themes_invoicing.sql` — `customers`, `invoice_themes`, `invoice_sequences`, `invoices`, `invoice_items`, `invoice_payments`, `invoice_audit_logs`, immutability triggers, and invoicing RPCs (`save_invoice_draft`, `delete_invoice_draft`, `issue_invoice`, `record_invoice_payment`, `cancel_invoice`, `set_default_invoice_theme`).
4. `20261218000400_storage_buckets_and_policies.sql` — Private storage buckets `product-images` and `invoice-assets` (5 MiB limit; JPEG, PNG, WebP) with tenant-scoped read/write/delete policies.

### Applying Migrations to a Supabase Project

1. **Authenticate the Supabase CLI**
   ```powershell
   npx supabase login
   ```
2. **Link to your existing or newly created Supabase project**
   ```powershell
   npx supabase link --project-ref <your-project-ref>
   ```
3. **Push migrations to the remote database**
   ```powershell
   npx supabase db push
   ```
4. **Verify the SQL contract locally (optional)**
   ```powershell
   node tests/sql-contract-check.mjs
   ```

---

## Available npm Scripts

Defined in [`package.json`](./package.json):

| Script | Command | Description |
|---|---|---|
| `npm run dev` | `vite` | Starts the Vite development server with HMR |
| `npm run build` | `vite build` | Builds the production bundle into `dist/` |
| `npm run preview` | `vite preview` | Locally previews the production build from `dist/` |

---

## Demo Instructions

You can explore Talley Shelf's workflows without creating an account using the isolated demo routes:

| Route | Screen | Description |
|---|---|---|
| `/` | Home Page | Includes the 9-step interactive Hero Product Walkthrough |
| `/demo` | Demo Dashboard | KPI overview for *Greenfield Supplies* |
| `/demo/inventory` | Demo Inventory | Product catalog, Stock-In, adjustments, and thresholds |
| `/demo/stock-history` | Demo Stock History | Ledger of simulated stock movements |
| `/demo/customers` | Demo Customers | Saved customer directory |
| `/demo/invoices` | Demo Invoices | Invoice list and status filtering |
| `/demo/invoices/:id` | Demo Invoice Detail | A4 preview, payments, and cancellation flow |
| `/demo/design-studio` | Demo Design Studio | Interactive A4 invoice theme customizer |
| `/demo/authorization` | Cedar Playground | Interactive AWS Cedar WASM policy evaluator |

All `/demo/*` pages run strictly in browser memory (`DemoContext`) and include a reset option without making any Supabase API calls.

---

## Testing

The repository uses Node's built-in test runner (`node:test`) and standalone verification scripts:

- **Unit & Integration Test Suite (58 tests across 9 suites):**
  ```powershell
  node --test tests/*.test.mjs
  ```
  Covers:
  - `auth-workspace.test.mjs` — Workspace normalization, role checks, route access gates, RPC wrappers
  - `cedar-authorization.test.mjs` — Cedar WASM initialization, schema/policy validation, and `ALLOW`/`DENY` scenarios
  - `dashboard.test.mjs` — Inventory valuation, low-stock sorting, collection rates, unit grouping
  - `hero-demo.test.mjs` — 9-step hero walkthrough determinism
  - `inventory.test.mjs` — `numeric(12,3)` math, null cost safety, stock classification, validation helpers
  - `invoice-design-studio.test.mjs` — Theme payloads, asset path extraction, signed URL resolution
  - `invoice-pdf.test.mjs` — Multi-page A4 PDF generation and filename sanitization
  - `invoices.test.mjs` — Line/invoice totals, stock shortfalls, financial-year helpers
  - `public-demo.test.mjs` — Seed data integrity, zero-Supabase isolation in `/demo`, route & `vercel.json` checks

- **SQL Migration Contract Check (43 checks):**
  ```powershell
  node tests/sql-contract-check.mjs
  ```
  Verifies all 4 migration files, RLS enablement on all 16 tables, zero `anon` grants, `SECURITY DEFINER` `search_path` hardening, and storage bucket policies.

- **Live Anonymous Isolation Check (requires `.env.local`):**
  ```powershell
  node tests/live-anon-isolation.mjs
  ```
  Verifies that unauthenticated (`anon`) requests to your configured Supabase project cannot read tenant tables.

---

## Security Considerations

- **Row-Level Security (RLS):** Every application table enables RLS and gates access through `is_business_member(business_id)` and `has_business_role(business_id, roles)`.
- **Anti-IDOR Composite Foreign Keys:** Business-owned child tables reference parent records using composite foreign keys `(business_id, id)` so cross-tenant row linking is rejected by PostgreSQL.
- **Hardened `SECURITY DEFINER` RPCs:** State-changing operations (workspace creation, stock movements, invoice drafting/issuance/payment/cancellation) execute inside `SECURITY DEFINER` functions with `SET search_path TO 'pg_catalog', 'public'` and explicit membership/role checks.
- **Immutable Financial & Stock Ledgers:** Database triggers prevent mutation of `inventory_movements`, `invoice_payments`, `invoice_audit_logs`, and issued/cancelled `invoices` and `invoice_items`.
- **Private Storage & Signed URLs:** `product-images` and `invoice-assets` are private buckets enforcing a 5 MiB size limit, strict MIME allowlist (`image/jpeg`, `image/png`, `image/webp`), and `<business_id>/` path prefix checks.
- **Client-Side Cedar Boundary:** `@cedar-policy/cedar-wasm` in `/demo/authorization` is strictly an educational simulation and is never relied upon for production access control.

---

## Deployment Instructions

> **Status:** Deployment configuration (`vercel.json`) is present in the repository; no live production URL is published in this documentation.

[`vercel.json`](./vercel.json) configures a catch-all SPA rewrite so React Router handles client-side routes (`/app/*`, `/demo/*`, `/login`, etc.):

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "rewrites": [
    {
      "source": "/(.*)",
      "destination": "/index.html"
    }
  ]
}
```

To deploy to **Vercel**:
1. Import the repository into Vercel.
2. Set the Framework Preset to **Vite** (`npm run build`, output directory `dist`).
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` under **Project Settings → Environment Variables**.
4. Ensure your Supabase Authentication **Site URL** and **Redirect URLs** include your deployed domain.

---

## Roadmap

Planned enhancements noted in [`docs/DEVELOPMENT_PLAN.md`](./docs/DEVELOPMENT_PLAN.md) and [`docs/DATABASE_ARCHITECTURE.md`](./docs/DATABASE_ARCHITECTURE.md):
- Multi-warehouse / bin-location inventory & stock transfers
- Credit notes & partial invoice returns
- Tokenized email invitations for workspace team members
- Suppliers, purchase orders & lot/FIFO costing
- E-invoicing / IRN & automated tax filing extensions
- Capture and embed UI screenshots in `README.md`

---

## Contributing

1. Fork the repository and create a feature branch (`git checkout -b feat/your-feature`).
2. Keep changes scoped and follow existing JavaScript/JSX conventions (no TypeScript).
3. Run `node --test tests/*.test.mjs`, `node tests/sql-contract-check.mjs`, and `npm run build` before opening a pull request.
4. Never commit `.env.local`, secrets, or credentials.

---

## License

This project is licensed under the **Apache License 2.0**. See the [LICENSE](./LICENSE) file for the full license text.

You may use, modify, and redistribute this software subject to the terms and conditions of the Apache License 2.0.

---

## Acknowledgements

- [React](https://react.dev/) & [Vite](https://vite.dev/)
- [Tailwind CSS](https://tailwindcss.com/)
- [Supabase](https://supabase.com/) (PostgreSQL 17, Auth, Storage, RLS)
- [AWS Cedar Policy (`@cedar-policy/cedar-wasm`)](https://www.cedarpolicy.com/)
- [Lucide Icons](https://lucide.dev/) & [Framer Motion](https://www.framer.com/motion/)
