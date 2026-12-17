# CommerceOS POS — Phase 1 Foundation

A modular, commercial-ready Point of Sale (POS) foundation built with **React + TypeScript + Vite**, **Express + TypeScript**, **PostgreSQL (Cloud SQL)**, **Drizzle ORM**, and **Firebase Authentication**.

## Implemented Phase 1 Features

1. **Authentication & Role-Based Access Control (RBAC)**
   - Google Sign-In via Firebase Auth (`src/lib/firebase.ts`) with server-side ID token verification (`src/lib/firebase-admin.ts` & `src/server/middleware/auth.ts`).
   - Automatic PostgreSQL user sync (`users` table). The first user to sign in is provisioned as `admin`; subsequent sign-ins default to `cashier` unless pre-authorized by an administrator in **Store & Team**.
   - Three enforced roles: `admin`, `manager`, and `cashier`.

2. **Admin & Manager Dashboard**
   - Live SQL aggregations (`src/server/services/dashboardService.ts`): Today's Revenue, Order Count, Average Order Value, Inventory Retail Value, 7-day / 30-day revenue trend chart, Top Selling Products, Low Stock Queue, and Recent Transactions.

3. **Product Catalog & Categories**
   - Full CRUD for product categories (`categories`) and products (`products`) with search by name, SKU, or barcode.
   - Prices and costs are stored as integer cents (`price_cents`, `cost_cents`) to guarantee exact financial math.

4. **Inventory & Stock Movement Ledger**
   - Real-time stock quantity tracking (`stock_quantity`), configurable low-stock thresholds, inventory valuation, and an immutable `inventory_movements` ledger recording every sale, restock, damage write-off, manual adjustment, and voided-sale return.

5. **POS Billing Register & Authoritative Checkout**
   - Fast desktop and tablet 2-pane register with category tabs, `/` keyboard search focus, barcode/SKU quick-add on `Enter`, cart quantity controls, and order-level percentage or fixed discounts.
   - All line totals, proportional tax (`tax_rate_bps` + per-product `is_taxable`), discounts, cash change due, and atomic stock deductions (`WHERE stock_quantity >= qty`) are computed and validated exclusively on the backend inside PostgreSQL transactions (`src/server/services/saleService.ts`).

6. **Printable Receipts & Sales History**
   - Dedicated thermal-friendly `@media print` receipt modal (`src/components/ReceiptModal.tsx`) shown on checkout and accessible from Sales History.
   - Filterable Sales History with receipt inspection/reprinting and Manager/Admin voiding (automatically restores stock).

7. **Client-Specific Deployment & Extensibility**
   - Store identity, currency, tax rate, receipt copy, business type, and enabled modules live in `store_settings` (seeded from `POS_*` environment variables in `.env.example`), never hardcoded.
   - Sales include `client_reference_id` (unique UUID idempotency key) to safely support Phase 2 offline queue synchronization without duplicate transactions.

## Architecture Layout

```text
├── server.ts                       # Express server + Vite dev middleware / static prod serving
├── src/
│   ├── db/
│   │   ├── schema.ts               # PostgreSQL tables & relations (Drizzle ORM)
│   │   ├── index.ts                # Lazy pg.Pool + Drizzle instance (SQL_* env vars)
│   │   ├── drizzle.config.ts       # Drizzle Kit schema configuration
│   │   └── seed.ts                 # Idempotent initial catalog & store settings seeder
│   ├── lib/
│   │   ├── firebase.ts             # Client Firebase Auth + authFetch
│   │   └── firebase-admin.ts       # Server Firebase Admin token verifier
│   ├── server/
│   │   ├── config/env.ts           # Environment-driven client defaults
│   │   ├── middleware/auth.ts      # Token verification + RBAC guards
│   │   ├── validators/posValidators.ts
│   │   ├── services/               # Modular domain services (products, categories, inventory, sales, dashboard, settings, users)
│   │   └── routes/api.ts           # REST endpoints (/api/*)
│   ├── components/                 # Modular React UI views & modals
│   ├── services/api.ts             # Typed frontend API client
│   ├── types/pos.ts                # Shared frontend interfaces
│   └── utils/format.ts             # Currency, tax basis point & date formatters
```

## Setup & Deployment Notes

1. **Environment Variables** (see `.env.example`):
   - Database: `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD`
   - Optional client defaults: `POS_STORE_NAME`, `POS_BUSINESS_TYPE`, `POS_CURRENCY_CODE`, `POS_CURRENCY_SYMBOL`, `POS_TAX_RATE_BPS`, `POS_TAX_LABEL`, `POS_RECEIPT_FOOTER`
2. **Schema Push & Seeding**:
   - Schema is managed via `src/db/drizzle.config.ts` (`npx drizzle-kit push --config=src/db/drizzle.config.ts`).
   - Initial store settings, categories, products, and sample orders are seeded idempotently via `src/db/seed.ts` (and automatically on first authenticated bootstrap if the database is empty).
3. **Run**:
   - Development: `npm run dev` (starts Express + Vite middleware on port `3000`)
   - Production: `npm run build` followed by `npm start`
