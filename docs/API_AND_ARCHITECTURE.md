# BillPro — API & Architecture Documentation

## 1. System Architecture

BillPro is a **multi-tenant SaaS** platform with strict tenant (`businessId`) and role-based permission isolation.

```
[React 19 + Vite PWA (Vercel)]
        │  HTTPS + Bearer JWT + HttpOnly Refresh Cookie
        ▼
[Express 4 + TypeScript API (Render)]
  ├── Security Middleware: Helmet, Strict CORS, Rate Limiter, NoSQL Sanitizer
  ├── Auth & RBAC: JWT Access (15m) + Rotating Refresh Sessions (30d)
  ├── Tenant Guard: Membership + Plan Entitlements + Branch Scope
  └── Core Engines (Integer Paise Arithmetic + Mongo Transactions):
        ├── POS & Checkout Engine (Idempotent, Stock Deduction)
        ├── GST Invoice & Numbering Engine (FY Sequences, CGST/SGST/IGST/Cess)
        ├── Inventory & Batch/Serial/Variant Engine
        ├── Purchase Orders, GRNs & Returns
        ├── Double-Entry Accounting (Balanced Debits/Credits, Trial Balance, P&L, BS)
        ├── Analytics & Reporting Pipelines
        ├── Industry Modules (Restaurant, Clothing, Electronics, Pharmacy, Grocery, Wholesale, Services)
        ├── Offline Sync & Integrations (WhatsApp, Email, SMS, Razorpay, GST)
        └── SaaS Subscriptions & Super Admin
        │
        ▼
[MongoDB Atlas Replica Set]
```

---

## 2. Core API Endpoints (`/api/v1`)

### Health & Public Webhooks
- `GET /api/v1/health` — Service health probe
- `POST /api/v1/webhooks/billing` — Signature-verified (`x-billpro-signature`) idempotent subscription billing webhook

### Authentication (`/api/v1/auth`)
- `POST /register`, `POST /login`, `POST /refresh`, `POST /logout`, `GET /me`, `POST /switch-business`

### Business-Scoped Routes (`/api/v1/businesses/:businessId/...`)
- **Organization & RBAC**: `/branches`, `/warehouses`, `/roles`, `/members`, `/audit-logs`, `/settings`
- **Catalog & Inventory**: `/products`, `/categories`, `/brands`, `/units`, `/stock`, `/stock/adjust`, `/stock/transfer`, `/stock/movements`
- **CRM & Suppliers**: `/customers`, `/customers/:id/statement`, `/suppliers`, `/suppliers/:id/statement`, `/parties/import`, `/parties/export`
- **POS & Checkout**: `/pos/checkout`, `/pos/held-carts`, `/pos/held-carts/:id/resume`
- **GST Invoices**: `/invoices`, `/invoices/:id`, `/invoices/:id/cancel`, `/invoices/:id/payments`, `/invoices/:id/credit-note`, `/invoices/:id/debit-note`
- **Purchases**: `/purchases`, `/purchases/:id/receive`, `/purchases/:id/payments`, `/purchases/:id/return`
- **Finance & Accounting**: `/accounting/accounts`, `/accounting/journals`, `/accounting/journals/:id/reverse`, `/accounting/vouchers`, `/accounting/trial-balance`, `/accounting/profit-loss`, `/accounting/balance-sheet`, `/accounting/reconcile`
- **Analytics**: `/analytics/overview`, `/analytics/sales`, `/analytics/inventory`, `/analytics/gst`
- **Industry Modules**: `/industry/restaurant/*`, `/industry/wholesale/*`, `/industry/services/*`, `/industry/electronics/*`, `/industry/pharmacy/*`
- **Offline & Integrations**: `/integrations`, `/integrations/:provider/test`, `/sync/offline-batch`, `/notifications/send`
- **Subscription**: `/subscription`, `/subscription/upgrade`, `/subscription/cancel`

### Super Admin (`/api/v1/admin`)
- Requires `isPlatformAdmin === true` on the authenticated `User`.
- `GET /dashboard`, `GET /businesses`, `PATCH /businesses/:id/status`, `GET /plans`, `PATCH /plans/:id`, `GET /audit-logs`, `GET /settings`, `PATCH /settings`

---

## 3. Financial & Security Guarantees

1. **Integer Paise Arithmetic**: All prices, discounts, taxes, and ledger postings are calculated in integer paise (`100` paise = ₹1.00) to avoid floating-point rounding drift.
2. **Idempotency & Concurrency**: POS checkout enforces `idempotencyKey` and atomic/transactional stock checks to prevent duplicate invoices or overselling under concurrent requests.
3. **Double-Entry Immutability**: Posted `JournalEntry` records enforce `totalDebit === totalCredit` and can only be corrected via explicit reversal entries.
4. **NoSQL Injection & XSS Defense**: Global `sanitizeNoSqlPayload` middleware strips `$`-prefixed keys and dotted keys; `helmet` sets strict security headers; Zod validates all request payloads.
