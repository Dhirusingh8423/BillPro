import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test_access_secret_key_with_at_least_32_characters';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_key_with_at_least_32_characters';
process.env.JWT_ACCESS_EXPIRES_IN = '15m';
process.env.JWT_REFRESH_EXPIRES_DAYS = '7';
process.env.BCRYPT_ROUNDS = '4';
process.env.CORS_ORIGIN = 'http://localhost:5173';
process.env.BILLING_WEBHOOK_SECRET = 'test_billing_webhook_secret_32_chars';
import { createApp } from '../app.js';
import { getEnv, resetEnvCache } from '../config/env.js';
let mongod;
let app;
describe('BillPro Phase 14 — Security Audit, Concurrency & End-to-End Lifecycle', () => {
    beforeAll(async () => {
        resetEnvCache();
        mongod = await MongoMemoryServer.create();
        await mongoose.connect(mongod.getUri());
        app = createApp();
    });
    afterAll(async () => {
        await mongoose.disconnect();
        await mongod.stop();
    });
    beforeEach(async () => {
        const collections = mongoose.connection.collections;
        for (const key of Object.keys(collections)) {
            await collections[key].deleteMany({});
        }
    });
    it('strips NoSQL injection operators and sets Helmet security headers', async () => {
        const res = await request(app)
            .post('/api/v1/auth/login')
            .send({
            email: { $ne: null },
            password: { $gt: '' },
        });
        expect(res.status).toBe(400);
        expect(res.headers['x-content-type-options']).toBe('nosniff');
        expect(res.headers['x-powered-by']).toBeUndefined();
    });
    it('rejects dev default BILLING_WEBHOOK_SECRET when NODE_ENV=production', () => {
        const prevEnv = process.env.NODE_ENV;
        const prevWebhook = process.env.BILLING_WEBHOOK_SECRET;
        try {
            process.env.NODE_ENV = 'production';
            delete process.env.BILLING_WEBHOOK_SECRET;
            resetEnvCache();
            expect(() => getEnv()).toThrow(/BILLING_WEBHOOK_SECRET/);
        }
        finally {
            process.env.NODE_ENV = prevEnv;
            process.env.BILLING_WEBHOOK_SECRET = prevWebhook;
            resetEnvCache();
        }
    });
    it('prevents overselling under concurrent parallel POS checkouts', async () => {
        const reg = await request(app).post('/api/v1/auth/register').send({
            name: 'Concurrency Owner',
            email: 'conc@test.in',
            password: 'Password123',
            businessName: 'Concurrency Store',
            businessType: 'retail',
        });
        const token = reg.body.data.accessToken;
        const businessId = reg.body.data.memberships[0].businessId;
        const prodRes = await request(app)
            .post(`/api/v1/businesses/${businessId}/products`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            name: 'Limited Edition Watch',
            sku: 'WCH-1',
            category: 'Accessories',
            hsn: '910211',
            gstRate: 18,
            sellingPricePaise: 100000,
            openingStock: 3,
        })
            .expect(201);
        const productId = prodRes.body.data.product.id;
        // Fire two simultaneous checkouts each requesting 2 units (total 4 > 3 available)
        const [r1, r2] = await Promise.all([
            request(app)
                .post(`/api/v1/businesses/${businessId}/pos/checkout`)
                .set('Authorization', `Bearer ${token}`)
                .send({
                idempotencyKey: 'concurrent-key-1',
                finalize: true,
                payments: [{ mode: 'UPI', amountPaise: 236000 }],
                items: [{ productId, qty: 2 }],
            }),
            request(app)
                .post(`/api/v1/businesses/${businessId}/pos/checkout`)
                .set('Authorization', `Bearer ${token}`)
                .send({
                idempotencyKey: 'concurrent-key-2',
                finalize: true,
                payments: [{ mode: 'UPI', amountPaise: 236000 }],
                items: [{ productId, qty: 2 }],
            }),
        ]);
        const statuses = [r1.status, r2.status].sort();
        expect(statuses).toEqual([201, 400]);
        const prodAfter = await request(app)
            .get(`/api/v1/businesses/${businessId}/products`)
            .set('Authorization', `Bearer ${token}`)
            .expect(200);
        expect(prodAfter.body.data.products[0].stock).toBe(1);
    });
    it('completes full E2E business lifecycle: register -> product -> customer -> sale -> payment -> accounting', async () => {
        const reg = await request(app).post('/api/v1/auth/register').send({
            name: 'E2E Owner',
            email: 'e2e@test.in',
            password: 'Password123',
            businessName: 'E2E Enterprises',
            businessType: 'retail',
            gstin: '27AABCU9603R1ZM',
        });
        const token = reg.body.data.accessToken;
        const businessId = reg.body.data.memberships[0].businessId;
        const prod = await request(app)
            .post(`/api/v1/businesses/${businessId}/products`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            name: 'E2E Gadget',
            sku: 'E2E-1',
            category: 'Electronics',
            hsn: '847160',
            gstRate: 18,
            purchasePricePaise: 40000,
            sellingPricePaise: 100000,
            openingStock: 10,
        })
            .expect(201);
        const cust = await request(app)
            .post(`/api/v1/businesses/${businessId}/customers`)
            .set('Authorization', `Bearer ${token}`)
            .send({ name: 'E2E Buyer', phone: '+919820011999', type: 'B2C' })
            .expect(201);
        // Partial credit sale: ₹1,000 paid on ₹2,360 bill
        const sale = await request(app)
            .post(`/api/v1/businesses/${businessId}/pos/checkout`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            customerId: cust.body.data.customer.id,
            finalize: true,
            allowCreditSale: true,
            payments: [{ mode: 'UPI', amountPaise: 100000 }],
            items: [{ productId: prod.body.data.product.id, qty: 2 }],
        })
            .expect(201);
        // Settle remaining ₹1,360
        await request(app)
            .post(`/api/v1/businesses/${businessId}/invoices/${sale.body.data.invoice.id}/payments`)
            .set('Authorization', `Bearer ${token}`)
            .send({ amountPaise: 136000, mode: 'Cash' })
            .expect(200);
        // Verify analytics & accounting reconciliation
        const reports = await request(app)
            .get(`/api/v1/businesses/${businessId}/finance/reports`)
            .set('Authorization', `Bearer ${token}`)
            .expect(200);
        expect(reports.body.data.trialBalance.isBalanced).toBe(true);
        expect(reports.body.data.reconciliation.operationalReceivablesPaise).toBe(0);
        expect(reports.body.data.reconciliation.operationalInventoryValuationPaise).toBe(320000); // 8 * 40000
    });
});
