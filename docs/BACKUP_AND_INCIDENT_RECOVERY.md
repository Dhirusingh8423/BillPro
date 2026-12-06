# BillPro — Database Backup, Indexes & Incident Recovery Guide

## 1. MongoDB Atlas Backup Strategy

Because BillPro stores immutable financial ledgers, GST invoices, and inventory movements, **Point-in-Time Recovery (PITR)** is mandatory for production.

1. **Continuous Cloud Backups (PITR)**:
   - Enable Atlas Continuous Backup on `M10+` clusters.
   - Retain oplog window for at least **7 days** (30 days recommended for financial compliance).
2. **Scheduled Snapshots**:
   - Daily snapshots retained for **14 days**.
   - Weekly snapshots retained for **8 weeks**.
   - Monthly snapshots retained for **12 months** (aligns with Indian GST annual return reconciliation).
3. **Logical Archive (`mongodump`)**:
   - Weekly encrypted `mongodump --archive --gzip` exported to cold object storage (S3/GCS with bucket versioning & SSE-KMS).
4. **Quarterly Restore Drills**:
   - Restore a snapshot into an isolated staging cluster and verify:
     - `GET /api/v1/health`
     - Trial Balance (`debits === credits`) across sample tenants
     - Invoice sequence continuity (`InvoiceSequence`)

---

## 2. Production Database Indexes

All critical uniqueness and tenant-isolation indexes are declared in Mongoose schemas:

- **Identity & Auth**: `User.email` (unique), `Role(businessId, slug)` (unique), `Membership(userId, businessId)` (unique), `RefreshSession.tokenHash` (unique)
- **Organization & Catalog**: `Branch(businessId, code)` (unique), `Product(businessId, sku)` (unique)
- **Parties**: `Customer(businessId, phone)` (unique), `Supplier(businessId, phone)` (unique)
- **POS & GST Invoices**:
  - `Invoice(businessId, invoiceNo)` (unique)
  - `Invoice(businessId, idempotencyKey)` (unique partial)
  - `InvoiceSequence(businessId, financialYear, invoiceType)` (unique)
- **Inventory & Purchases**:
  - `StockBalance(businessId, productId, warehouseId)` (unique)
  - `StockBatch(businessId, productId, warehouseId, batchNumber)` (unique)
  - `Purchase(businessId, purchaseNo)` (unique)
- **Accounting**: `Account(businessId, code)` (unique), `JournalEntry(businessId, entryNo)` (unique)
- **Industry & SaaS**:
  - `DiningTable(businessId, branchId, tableNumber)` (unique)
  - `CustomerPriceRule(businessId, customerId, productId)` (unique)
  - `IntegrationConfig(businessId, provider)` (unique)
  - `Subscription.businessId` (unique), `BillingWebhookEvent.eventId` (unique)

---

## 3. Incident Recovery Runbook

### Scenario A: Suspected Secret / Token Compromise
1. Immediately rotate `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and/or `BILLING_WEBHOOK_SECRET` in Render.
2. Restart the Render service (invalidates all active access & refresh JWTs).
3. Inspect `AuditLog` and `RefreshSession` collections for anomalous IP/user activity.

### Scenario B: Accidental Data Corruption / Bad Deployment
1. Roll back Render deployment to the previous healthy build.
2. If database state was corrupted, put the API in maintenance mode, restore Atlas PITR to the timestamp immediately prior to the incident, and verify financial reconciliation (`TrialBalance` and `StockBalance`) before re-enabling traffic.

### Scenario C: Duplicate Webhook or Offline Sync Retry
- **Billing Webhooks**: `BillingWebhookEvent.eventId` enforces idempotency; safe to replay from payment gateway dashboard.
- **Offline POS Sync**: `Invoice(businessId, idempotencyKey)` prevents duplicate invoice creation on unstable mobile networks.

### Scenario D: Failed Inventory / Accounting Post-Deployment Check
- Never manually edit finalized `Invoice` or posted `JournalEntry` documents in MongoDB.
- Use controlled **Credit Notes / Purchase Returns / Journal Reversals** via the application API so audit trails remain intact.
