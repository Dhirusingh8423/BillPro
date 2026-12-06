# BillPro — Multi-Tenant SaaS Billing, POS, GST & Accounting Platform

BillPro is a full-stack, multi-tenant business operating system designed for Indian retail, wholesale, pharmacy, restaurant, electronics, clothing, grocery, and service businesses.

## Key Capabilities

- **Multi-Tenant Organization & RBAC**: Isolated businesses, branches, warehouses, custom roles, permissions, and audit logs.
- **High-Speed POS & Checkout**: Barcode scanning, held carts, split payments, credit sales, idempotent checkout, and atomic stock deduction.
- **Indian GST Engine**: Tax Invoices, Bill of Supply, Proforma, Export, Credit/Debit Notes, CGST/SGST/IGST/Cess, HSN/SAC, reverse charge, FY numbering, and A4 / 58mm / 80mm printing.
- **Inventory & Purchases**: Multi-warehouse stock, batch/expiry tracking, serial numbers, variant matrices, POs, GRNs, supplier payments, and purchase returns.
- **Double-Entry Accounting**: Chart of accounts, immutable journal entries, controlled reversals, Trial Balance, P&L, Balance Sheet, and invoice/stock reconciliation.
- **Analytics & Industry Modules**: Aggregation-backed dashboards plus configurable Restaurant, Clothing, Electronics, Pharmacy, Grocery, Wholesale, and Services workflows.
- **Installable Offline-First PWA & SaaS Admin**: Service worker shell, IndexedDB offline draft queue with safe server sync, integrations, and Super Admin subscription management.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS v4, Zustand, React Router 7, Recharts, Lucide React
- **Backend**: Node.js 22, Express 4, TypeScript, MongoDB / Mongoose 8, Zod, Helmet, JWT (rotating refresh tokens)
- **Testing**: Vitest, Supertest, `mongodb-memory-server`

## Local Development

### Backend
```bash
cd backend
npm install
npm run dev
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

### Build & Tests
```bash
# Backend build & full test suite
cd backend && npm run build && npm test

# Frontend production build
cd frontend && npm run build
```

## Documentation

- [Production Deployment & Environment Guide](./docs/PRODUCTION_DEPLOYMENT.md)
- [Database Backup & Incident Recovery Guide](./docs/BACKUP_AND_INCIDENT_RECOVERY.md)
- [API & Architecture Documentation](./docs/API_AND_ARCHITECTURE.md)
