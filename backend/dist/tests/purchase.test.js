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
describe('BillPro Phase 8 — Purchases, GRN, Costing, Returns & Payables', () => {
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
    it('handles PO -> GRN with duplicate prevention, weighted-avg cost, damaged goods, partial payment, and return', async () => {
        const reg = await request(app).post('/api/v1/auth/register').send({
            name: 'Pur Owner',
            email: 'pur@test.in',
            password: 'Password123',
            businessName: 'Pur Store',
            businessType: 'retail',
            gstin: '27AABCU9603R1ZM',
        });
        const token = reg.body.data.accessToken;
        const businessId = reg.body.data.memberships[0].businessId;
        // Product starts with 10 units @ ₹100.00 (10000 paise)
        const prodRes = await request(app)
            .post(`/api/v1/businesses/${businessId}/products`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            name: 'Cotton Kurta',
            sku: 'KRT-01',
            category: 'Apparel',
            hsn: '620520',
            gstRate: 12,
            purchasePricePaise: 10000,
            sellingPricePaise: 25000,
            openingStock: 10,
        })
            .expect(201);
        const productId = prodRes.body.data.product.id;
        const supRes = await request(app)
            .post(`/api/v1/businesses/${businessId}/suppliers`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            name: 'Jaipur Textiles',
            phone: '+919829011223',
            gstin: '27AADCK4412E1Z5',
        })
            .expect(201);
        const supplierId = supRes.body.data.supplier.id;
        // 1. Create Purchase Order (does NOT increase stock yet)
        // 12 units (2 damaged -> 10 good) @ ₹200.00 (20000 paise) + 12% GST
        const poRes = await request(app)
            .post(`/api/v1/businesses/${businessId}/purchases`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            purchaseType: 'purchase_order',
            supplierId,
            confirmGoodsReceipt: false,
            items: [
                {
                    productId,
                    qty: 12,
                    damagedQty: 2,
                    unitCostPaise: 20000,
                    gstRate: 12,
                },
            ],
        })
            .expect(201);
        const purchaseId = poRes.body.data.purchase.id;
        expect(poRes.body.data.purchase.goodsReceiptConfirmed).toBe(false);
        expect(poRes.body.data.purchase.status).toBe('Ordered');
        // 2. Confirm Goods Receipt (GRN) -> increases stock by 10 (total 20) & updates weighted avg cost to ₹150 (15000 paise)
        await request(app)
            .post(`/api/v1/businesses/${businessId}/purchases/${purchaseId}/receive`)
            .set('Authorization', `Bearer ${token}`)
            .send({ supplierInvoiceNo: 'JT-INV-88' })
            .expect(200);
        // Duplicate GRN must be rejected with 409 CONFLICT
        await request(app)
            .post(`/api/v1/businesses/${businessId}/purchases/${purchaseId}/receive`)
            .set('Authorization', `Bearer ${token}`)
            .send({})
            .expect(409);
        const prodAfterGrn = await request(app)
            .get(`/api/v1/businesses/${businessId}/products`)
            .set('Authorization', `Bearer ${token}`)
            .expect(200);
        expect(prodAfterGrn.body.data.products[0].stock).toBe(20);
        expect(prodAfterGrn.body.data.products[0].purchasePricePaise).toBe(15000);
        // 3. Partial Supplier Payment (₹1,000.00 on ₹2,688.00 bill)
        const payRes = await request(app)
            .post(`/api/v1/businesses/${businessId}/purchases/${purchaseId}/payments`)
            .set('Authorization', `Bearer ${token}`)
            .send({ amountPaise: 100000, mode: 'Bank Transfer' })
            .expect(200);
        expect(payRes.body.data.status).toBe('Partial');
        expect(payRes.body.data.balanceDuePaise).toBe(168800);
        // 4. Purchase Return of 2 units -> stock becomes 18
        const retRes = await request(app)
            .post(`/api/v1/businesses/${businessId}/purchases/${purchaseId}/return`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            reason: 'Size mismatch',
            items: [{ productId, qty: 2 }],
        })
            .expect(201);
        expect(retRes.body.data.purchaseReturn.purchaseNo).toContain('PR/');
        const prodAfterReturn = await request(app)
            .get(`/api/v1/businesses/${businessId}/products`)
            .set('Authorization', `Bearer ${token}`)
            .expect(200);
        expect(prodAfterReturn.body.data.products[0].stock).toBe(18);
        // 5. Analytics & Payables report
        const analytics = await request(app)
            .get(`/api/v1/businesses/${businessId}/purchases/analytics`)
            .set('Authorization', `Bearer ${token}`)
            .expect(200);
        expect(analytics.body.data.summary.ordersCount).toBe(1);
        expect(analytics.body.data.supplierBreakdown).toHaveLength(1);
    });
});
