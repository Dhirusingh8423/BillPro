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
describe('BillPro Phase 4 — Product, Warehouse & Inventory Calculations', () => {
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
    it('creates products with opening stock, computes integer-paise valuation, transfers stock, and prevents overselling', async () => {
        const reg = await request(app).post('/api/v1/auth/register').send({
            name: 'Inv Owner',
            email: 'inv@test.in',
            password: 'Password123',
            businessName: 'Inv Store',
            businessType: 'retail',
        });
        const token = reg.body.data.accessToken;
        const businessId = reg.body.data.memberships[0].businessId;
        // Fetch branches & default warehouse
        const branchRes = await request(app)
            .get(`/api/v1/businesses/${businessId}/branches`)
            .set('Authorization', `Bearer ${token}`)
            .expect(200);
        const hqBranchId = branchRes.body.data.branches[0].id;
        const wh1Res = await request(app)
            .get(`/api/v1/businesses/${businessId}/warehouses`)
            .set('Authorization', `Bearer ${token}`)
            .expect(200);
        const wh1Id = wh1Res.body.data.warehouses[0].id;
        // Create second warehouse
        const wh2Res = await request(app)
            .post(`/api/v1/businesses/${businessId}/warehouses`)
            .set('Authorization', `Bearer ${token}`)
            .send({ branchId: hqBranchId, name: 'West Godown', code: 'WH-WEST' })
            .expect(201);
        const wh2Id = wh2Res.body.data.warehouse.id;
        // Create product with 10 opening stock @ ₹500.00 cost (50000 paise)
        const prodRes = await request(app)
            .post(`/api/v1/businesses/${businessId}/products`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            name: 'Thermal Printer 80mm',
            sku: 'PRT-80',
            barcode: '8909999000111',
            category: 'Hardware',
            hsn: '844332',
            gstRate: 18,
            purchasePricePaise: 50000,
            sellingPricePaise: 75000,
            openingStock: 10,
        })
            .expect(201);
        const productId = prodRes.body.data.product.id;
        expect(prodRes.body.data.product.stock).toBe(10);
        // Barcode lookup works
        const barcodeRes = await request(app)
            .get(`/api/v1/businesses/${businessId}/products/barcode/8909999000111`)
            .set('Authorization', `Bearer ${token}`)
            .expect(200);
        expect(barcodeRes.body.data.product.sku).toBe('PRT-80');
        // Category safe delete fails while product is active
        const catList = await request(app)
            .get(`/api/v1/businesses/${businessId}/categories`)
            .set('Authorization', `Bearer ${token}`)
            .expect(200);
        const hwCat = catList.body.data.categories.find((c) => c.name === 'Hardware');
        await request(app)
            .delete(`/api/v1/businesses/${businessId}/categories/${hwCat.id}`)
            .set('Authorization', `Bearer ${token}`)
            .expect(409);
        // Transfer 4 units from WH-HQ to WH-WEST
        const transferRes = await request(app)
            .post(`/api/v1/businesses/${businessId}/inventory/movements`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            productId,
            warehouseId: wh1Id,
            toWarehouseId: wh2Id,
            type: 'transfer',
            quantity: 4,
        })
            .expect(201);
        expect(transferRes.body.data.sourceBalance).toBe(6);
        expect(transferRes.body.data.destBalance).toBe(4);
        // Overselling prevention: trying to stock_out 8 from WH-HQ (only 6 left) must fail
        const oversell = await request(app)
            .post(`/api/v1/businesses/${businessId}/inventory/movements`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            productId,
            warehouseId: wh1Id,
            type: 'stock_out',
            quantity: 8,
        });
        expect(oversell.status).toBe(400);
        expect(oversell.body.error.code).toBe('INSUFFICIENT_STOCK');
        // Batch & Expiry stock_in + valuation check
        await request(app)
            .post(`/api/v1/businesses/${businessId}/inventory/movements`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            productId,
            warehouseId: wh1Id,
            type: 'stock_in',
            quantity: 5,
            batchNumber: 'BATCH-2026-A',
            expiryDate: new Date(Date.now() + 15 * 86400000).toISOString(),
        })
            .expect(201);
        // Total stock = 10 + 5 = 15 units @ 50000 paise = 750000 paise valuation
        const summaryRes = await request(app)
            .get(`/api/v1/businesses/${businessId}/inventory/summary`)
            .set('Authorization', `Bearer ${token}`)
            .expect(200);
        expect(summaryRes.body.data.totalUnits).toBe(15);
        expect(summaryRes.body.data.totalValuationPaise).toBe(750000);
        const batchRes = await request(app)
            .get(`/api/v1/businesses/${businessId}/inventory/batches`)
            .set('Authorization', `Bearer ${token}`)
            .expect(200);
        expect(batchRes.body.data.batches).toHaveLength(1);
        expect(batchRes.body.data.batches[0].batchNumber).toBe('BATCH-2026-A');
    });
    it('enforces tenant isolation on inventory and product endpoints', async () => {
        const userA = await request(app).post('/api/v1/auth/register').send({
            name: 'Tenant A',
            email: 'a@inv.in',
            password: 'Password123',
            businessName: 'Store A',
            businessType: 'retail',
        });
        const userB = await request(app).post('/api/v1/auth/register').send({
            name: 'Tenant B',
            email: 'b@inv.in',
            password: 'Password123',
            businessName: 'Store B',
            businessType: 'retail',
        });
        const tokenA = userA.body.data.accessToken;
        const businessBId = userB.body.data.memberships[0].businessId;
        const res = await request(app)
            .get(`/api/v1/businesses/${businessBId}/inventory/summary`)
            .set('Authorization', `Bearer ${tokenA}`);
        expect(res.status).toBe(403);
        expect(res.body.error.code).toBe('TENANT_ACCESS_DENIED');
    });
});
