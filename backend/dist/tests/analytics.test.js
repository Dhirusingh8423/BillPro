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
describe('BillPro Phase 10 — Analytics & Financial Reconciliation', () => {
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
    it('reconciles sales, COGS, GST HSN summaries, dead stock, and drill-down transactions', async () => {
        const reg = await request(app).post('/api/v1/auth/register').send({
            name: 'Analytics Owner',
            email: 'ana@test.in',
            password: 'Password123',
            businessName: 'Analytics Co',
            businessType: 'retail',
            gstin: '27AABCU9603R1ZM',
        });
        const token = reg.body.data.accessToken;
        const businessId = reg.body.data.memberships[0].businessId;
        // Sold product: cost ₹500 (50000), sell ₹1,000 (100000) + 18% GST
        const p1 = await request(app)
            .post(`/api/v1/businesses/${businessId}/products`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            name: 'Fast Speaker',
            sku: 'SPK-1',
            category: 'Electronics',
            hsn: '851821',
            gstRate: 18,
            purchasePricePaise: 50000,
            sellingPricePaise: 100000,
            openingStock: 10,
        })
            .expect(201);
        // Unsold product (dead stock): 5 units @ ₹200
        await request(app)
            .post(`/api/v1/businesses/${businessId}/products`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            name: 'Slow Cable',
            sku: 'CBL-9',
            category: 'Electronics',
            hsn: '854442',
            gstRate: 18,
            purchasePricePaise: 20000,
            sellingPricePaise: 40000,
            openingStock: 5,
        })
            .expect(201);
        // Sell 2 Fast Speakers = ₹2,000 taxable + ₹360 GST = ₹2,360 total; COGS = 2 * 500 = ₹1,000
        await request(app)
            .post(`/api/v1/businesses/${businessId}/pos/checkout`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            finalize: true,
            payments: [{ mode: 'UPI', amountPaise: 236000 }],
            items: [{ productId: p1.body.data.product.id, qty: 2, discountPercent: 0 }],
        })
            .expect(201);
        const anaRes = await request(app)
            .get(`/api/v1/businesses/${businessId}/analytics`)
            .set('Authorization', `Bearer ${token}`)
            .expect(200);
        const data = anaRes.body.data;
        expect(data.sales.daily).toHaveLength(1);
        expect(data.sales.byBranch).toHaveLength(1);
        expect(data.sales.byCashier).toHaveLength(1);
        expect(data.sales.byProduct[0].unitsSold).toBe(2);
        expect(data.finance.revenuePaise).toBe(236000);
        expect(data.finance.cogsPaise).toBe(100000);
        expect(data.finance.grossProfitPaise).toBe(100000); // 200000 taxable - 100000 COGS
        expect(data.inventory.fastMoving[0].name).toBe('Fast Speaker');
        expect(data.inventory.deadStock).toHaveLength(1);
        expect(data.inventory.deadStock[0].sku).toBe('CBL-9');
        expect(data.gst.taxableSalesPaise).toBe(200000);
        expect(data.gst.cgstPaise).toBe(18000);
        expect(data.gst.sgstPaise).toBe(18000);
        expect(data.gst.hsnSummary).toHaveLength(1);
        expect(data.gst.hsnSummary[0].hsn).toBe('851821');
        // Drill-down into product
        const drill = await request(app)
            .get(`/api/v1/businesses/${businessId}/analytics/drilldown?dimension=product&key=Fast%20Speaker`)
            .set('Authorization', `Bearer ${token}`)
            .expect(200);
        expect(drill.body.data.transactions).toHaveLength(1);
        expect(drill.body.data.transactions[0].totalPaise).toBe(236000);
    });
});
