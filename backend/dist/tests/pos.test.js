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
import { createApp } from '../app.js';
import { resetEnvCache } from '../config/env.js';
let mongod;
let app;
describe('BillPro Phase 6 — POS Checkout, GST, Split Payments & Idempotency', () => {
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
    it('handles idempotent split-payment checkout, change calculation, stock deduction, and prevents overselling', async () => {
        const reg = await request(app).post('/api/v1/auth/register').send({
            name: 'POS Owner',
            email: 'pos@test.in',
            password: 'Password123',
            businessName: 'POS Store',
            businessType: 'retail',
            gstin: '27AABCU9603R1ZM',
        });
        const token = reg.body.data.accessToken;
        const businessId = reg.body.data.memberships[0].businessId;
        // Product: ₹1,000.00 (100000 paise) + 18% GST = ₹1,180.00 each, 10 in stock
        const prodRes = await request(app)
            .post(`/api/v1/businesses/${businessId}/products`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            name: 'Smart POS Stand',
            sku: 'POS-01',
            category: 'Hardware',
            hsn: '847160',
            gstRate: 18,
            sellingPricePaise: 100000,
            purchasePricePaise: 60000,
            openingStock: 10,
        })
            .expect(201);
        const productId = prodRes.body.data.product.id;
        // Checkout 2 units = ₹2,360.00 (236000 paise) using Split: UPI ₹1,000 + Cash ₹1,500 => ₹140 change
        const idemKey = 'idem-checkout-001';
        const checkout1 = await request(app)
            .post(`/api/v1/businesses/${businessId}/pos/checkout`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            idempotencyKey: idemKey,
            discountPercent: 0,
            applyRoundOff: true,
            finalize: true,
            payments: [
                { mode: 'UPI', amountPaise: 100000 },
                { mode: 'Cash', amountPaise: 150000 },
            ],
            items: [{ productId, qty: 2, discountPercent: 0 }],
        })
            .expect(201);
        expect(checkout1.body.data.idempotentReplay).toBe(false);
        expect(checkout1.body.data.changePaise).toBe(14000);
        expect(checkout1.body.data.invoice.totalPaise).toBe(236000);
        expect(checkout1.body.data.invoice.cgstPaise).toBe(18000);
        expect(checkout1.body.data.invoice.sgstPaise).toBe(18000);
        expect(checkout1.body.data.invoice.paymentMode).toBe('Split');
        expect(checkout1.body.data.invoice.status).toBe('Paid');
        // Replay with same idempotencyKey returns existing invoice without deducting stock again
        const checkoutReplay = await request(app)
            .post(`/api/v1/businesses/${businessId}/pos/checkout`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            idempotencyKey: idemKey,
            finalize: true,
            payments: [{ mode: 'UPI', amountPaise: 236000 }],
            items: [{ productId, qty: 2, discountPercent: 0 }],
        })
            .expect(200);
        expect(checkoutReplay.body.data.idempotentReplay).toBe(true);
        expect(checkoutReplay.body.data.invoice.id).toBe(checkout1.body.data.invoice.id);
        // Stock should be 8 (10 - 2), NOT 6
        const prodList = await request(app)
            .get(`/api/v1/businesses/${businessId}/products`)
            .set('Authorization', `Bearer ${token}`)
            .expect(200);
        expect(prodList.body.data.products[0].stock).toBe(8);
        // Overselling 20 units must fail with INSUFFICIENT_STOCK
        const oversell = await request(app)
            .post(`/api/v1/businesses/${businessId}/pos/checkout`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            finalize: true,
            payments: [{ mode: 'Cash', amountPaise: 2360000 }],
            items: [{ productId, qty: 20, discountPercent: 0 }],
        });
        expect(oversell.status).toBe(400);
        expect(oversell.body.error.code).toBe('INSUFFICIENT_STOCK');
    });
    it('supports credit/partial sales, customer ledger updates, drafts, immutability, and held carts', async () => {
        const reg = await request(app).post('/api/v1/auth/register').send({
            name: 'Credit Owner',
            email: 'credit@test.in',
            password: 'Password123',
            businessName: 'Credit Store',
            businessType: 'wholesale',
        });
        const token = reg.body.data.accessToken;
        const businessId = reg.body.data.memberships[0].businessId;
        const prodRes = await request(app)
            .post(`/api/v1/businesses/${businessId}/products`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            name: 'Bulk Rice 25kg',
            sku: 'RICE-25',
            category: 'Groceries',
            hsn: '100630',
            gstRate: 5,
            sellingPricePaise: 100000,
            openingStock: 20,
        })
            .expect(201);
        const productId = prodRes.body.data.product.id;
        const custRes = await request(app)
            .post(`/api/v1/businesses/${businessId}/customers`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            name: 'Hotel Taj',
            phone: '+919820011223',
            type: 'B2B',
            gstin: '27AABCU9603R1ZM',
        })
            .expect(201);
        const customerId = custRes.body.data.customer.id;
        // Partial payment: ₹1,000.00 paid on ₹2,100.00 bill (2 * 1000 + 5% GST = 2100)
        const creditRes = await request(app)
            .post(`/api/v1/businesses/${businessId}/pos/checkout`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            customerId,
            finalize: true,
            allowCreditSale: true,
            payments: [{ mode: 'UPI', amountPaise: 100000 }],
            items: [{ productId, qty: 2, discountPercent: 0 }],
        })
            .expect(201);
        expect(creditRes.body.data.invoice.totalPaise).toBe(210000);
        expect(creditRes.body.data.invoice.paidPaise).toBe(100000);
        expect(creditRes.body.data.invoice.balanceDuePaise).toBe(110000);
        expect(creditRes.body.data.invoice.status).toBe('Pending');
        const stmtRes = await request(app)
            .get(`/api/v1/businesses/${businessId}/customers/${customerId}/statement`)
            .set('Authorization', `Bearer ${token}`)
            .expect(200);
        expect(stmtRes.body.data.customer.outstandingPaise).toBe(110000);
        expect(stmtRes.body.data.ledger).toHaveLength(2);
        // Finalized invoice cannot be re-finalized / modified (INVOICE_IMMUTABLE)
        const immutRes = await request(app)
            .post(`/api/v1/businesses/${businessId}/invoices/${creditRes.body.data.invoice.id}/finalize`)
            .set('Authorization', `Bearer ${token}`);
        expect(immutRes.status).toBe(403);
        expect(immutRes.body.error.code).toBe('INVOICE_IMMUTABLE');
        // Hold Cart + List + Delete
        const heldRes = await request(app)
            .post(`/api/v1/businesses/${businessId}/pos/held-carts`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            label: 'Counter 1 Hold',
            items: [
                {
                    productId,
                    name: 'Bulk Rice 25kg',
                    sku: 'RICE-25',
                    qty: 1,
                    unitPricePaise: 100000,
                    gstRate: 5,
                },
            ],
        })
            .expect(201);
        const listHeld = await request(app)
            .get(`/api/v1/businesses/${businessId}/pos/held-carts`)
            .set('Authorization', `Bearer ${token}`)
            .expect(200);
        expect(listHeld.body.data.carts).toHaveLength(1);
        await request(app)
            .delete(`/api/v1/businesses/${businessId}/pos/held-carts/${heldRes.body.data.cart.id}`)
            .set('Authorization', `Bearer ${token}`)
            .expect(200);
    });
});
