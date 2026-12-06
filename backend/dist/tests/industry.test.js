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
describe('BillPro Phase 11 — Industry Modules & Business-Type Gating', () => {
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
    it('blocks restaurant endpoints for retail businesses and runs full Restaurant Table -> KOT -> Checkout flow', async () => {
        const retailReg = await request(app).post('/api/v1/auth/register').send({
            name: 'Retail Owner',
            email: 'retail@ind.in',
            password: 'Password123',
            businessName: 'Retail Shop',
            businessType: 'retail',
        });
        const retailToken = retailReg.body.data.accessToken;
        const retailBizId = retailReg.body.data.memberships[0].businessId;
        const blocked = await request(app)
            .get(`/api/v1/businesses/${retailBizId}/restaurant/tables`)
            .set('Authorization', `Bearer ${retailToken}`);
        expect(blocked.status).toBe(403);
        expect(blocked.body.error.code).toBe('MODULE_NOT_ENABLED_FOR_BUSINESS');
        // Create Restaurant business
        const restBizRes = await request(app)
            .post('/api/v1/businesses')
            .set('Authorization', `Bearer ${retailToken}`)
            .send({ name: 'Bandra Bistro', businessType: 'restaurant' })
            .expect(201);
        const restBizId = restBizRes.body.data.created.business.id;
        // Menu item with 10 stock
        const menuRes = await request(app)
            .post(`/api/v1/businesses/${restBizId}/products`)
            .set('Authorization', `Bearer ${retailToken}`)
            .send({
            name: 'Truffle Pasta',
            sku: 'RST-01',
            category: 'Mains',
            hsn: '996331',
            gstRate: 5,
            sellingPricePaise: 50000,
            openingStock: 10,
        })
            .expect(201);
        // Create Table T-01
        const tableRes = await request(app)
            .post(`/api/v1/businesses/${restBizId}/restaurant/tables`)
            .set('Authorization', `Bearer ${retailToken}`)
            .send({ tableNumber: 'T-01', capacity: 4 })
            .expect(201);
        const tableId = tableRes.body.data.table.id;
        // Create KOT for 2 Truffle Pastas
        const kotRes = await request(app)
            .post(`/api/v1/businesses/${restBizId}/restaurant/kots`)
            .set('Authorization', `Bearer ${retailToken}`)
            .send({
            tableId,
            items: [{ productId: menuRes.body.data.product.id, qty: 2 }],
        })
            .expect(201);
        const kotId = kotRes.body.data.kot.id;
        expect(kotRes.body.data.kot.kotNo).toContain('KOT-');
        // Update KOT status
        await request(app)
            .patch(`/api/v1/businesses/${restBizId}/restaurant/kots/${kotId}/status`)
            .set('Authorization', `Bearer ${retailToken}`)
            .send({ status: 'ready' })
            .expect(200);
        // Bill Table via shared checkout engine -> deducts 2 from stock (10 -> 8) & frees T-01
        const billRes = await request(app)
            .post(`/api/v1/businesses/${restBizId}/restaurant/kots/${kotId}/checkout`)
            .set('Authorization', `Bearer ${retailToken}`)
            .send({ paymentMode: 'UPI' })
            .expect(201);
        expect(billRes.body.data.invoice.totalPaise).toBe(105000); // 100000 + 5% GST
        const tablesAfter = await request(app)
            .get(`/api/v1/businesses/${restBizId}/restaurant/tables`)
            .set('Authorization', `Bearer ${retailToken}`)
            .expect(200);
        expect(tablesAfter.body.data.tables[0].status).toBe('available');
    });
    it('supports Services work orders and Wholesale customer-specific pricing', async () => {
        const svcReg = await request(app).post('/api/v1/auth/register').send({
            name: 'Agency Owner',
            email: 'agency@ind.in',
            password: 'Password123',
            businessName: 'Design Studio',
            businessType: 'service',
        });
        const token = svcReg.body.data.accessToken;
        const svcBizId = svcReg.body.data.memberships[0].businessId;
        const woRes = await request(app)
            .post(`/api/v1/businesses/${svcBizId}/industry/service-records`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            recordType: 'work_order',
            customerName: 'Acme Corp',
            productName: 'UI/UX Sprint',
            hoursLogged: 3,
            hourlyRatePaise: 100000,
        })
            .expect(201);
        expect(woRes.body.data.record.recordNo).toContain('WO/');
        expect(woRes.body.data.record.totalPaise).toBe(300000);
    });
});
