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
describe('BillPro Phase 2 — Dashboard Aggregations & Branch Isolation', () => {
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
    it('returns zeroed metrics and default HQ branch for a newly registered business', async () => {
        const reg = await request(app).post('/api/v1/auth/register').send({
            name: 'Fresh Owner',
            email: 'fresh@test.in',
            password: 'Password123',
            businessName: 'Fresh Mart',
            businessType: 'retail',
        });
        const token = reg.body.data.accessToken;
        const businessId = reg.body.data.memberships[0].businessId;
        const branchesRes = await request(app)
            .get(`/api/v1/businesses/${businessId}/branches`)
            .set('Authorization', `Bearer ${token}`);
        expect(branchesRes.status).toBe(200);
        expect(branchesRes.body.data.branches).toHaveLength(1);
        expect(branchesRes.body.data.branches[0].code).toBe('HQ');
        const dashRes = await request(app)
            .get(`/api/v1/businesses/${businessId}/dashboard?preset=last_7_days`)
            .set('Authorization', `Bearer ${token}`);
        expect(dashRes.status).toBe(200);
        expect(dashRes.body.data.kpis.totalSalesPaise).toBe(0);
        expect(dashRes.body.data.kpis.totalInvoices).toBe(0);
        expect(dashRes.body.data.recentInvoices).toEqual([]);
    });
    it('aggregates integer-paise KPIs, charts, alerts, and branch filters accurately', async () => {
        const reg = await request(app).post('/api/v1/auth/register').send({
            name: 'Seeded Owner',
            email: 'seeded@test.in',
            password: 'Password123',
            businessName: 'Bandra Flagship',
            businessType: 'retail',
        });
        const token = reg.body.data.accessToken;
        const businessId = reg.body.data.memberships[0].businessId;
        await request(app)
            .post(`/api/v1/businesses/${businessId}/dev-seed`)
            .set('Authorization', `Bearer ${token}`)
            .expect(201);
        const dashAll = await request(app)
            .get(`/api/v1/businesses/${businessId}/dashboard?preset=last_7_days`)
            .set('Authorization', `Bearer ${token}`);
        expect(dashAll.status).toBe(200);
        const kpis = dashAll.body.data.kpis;
        // 1711000 + 2537000 + 412882 + 739200 = 5400082 paise
        expect(kpis.totalSalesPaise).toBe(5400082);
        expect(kpis.todayRevenuePaise).toBe(1711000);
        expect(kpis.totalInvoices).toBe(4);
        expect(kpis.outstandingPaymentsPaise).toBe(3076200); // 2537000 + (739200 - 200000)
        expect(kpis.totalCustomers).toBe(3);
        expect(kpis.totalProducts).toBe(4);
        expect(kpis.lowStockCount).toBe(2);
        expect(dashAll.body.data.topSellingProducts.length).toBeGreaterThan(0);
        expect(dashAll.body.data.upcomingPaymentReminders).toHaveLength(2);
        // Verify branch filtering narrows results to the selected branch
        const branchesRes = await request(app)
            .get(`/api/v1/businesses/${businessId}/branches`)
            .set('Authorization', `Bearer ${token}`);
        const blrBranch = branchesRes.body.data.branches.find((b) => b.code === 'BLR');
        const dashBlr = await request(app)
            .get(`/api/v1/businesses/${businessId}/dashboard?preset=last_7_days&branchId=${blrBranch.id}`)
            .set('Authorization', `Bearer ${token}`);
        expect(dashBlr.status).toBe(200);
        expect(dashBlr.body.data.kpis.totalInvoices).toBe(1);
        expect(dashBlr.body.data.kpis.totalSalesPaise).toBe(2537000);
    });
    it('blocks cross-tenant access to another business dashboard and branches', async () => {
        const userA = await request(app).post('/api/v1/auth/register').send({
            name: 'User A',
            email: 'a@dash.in',
            password: 'Password123',
            businessName: 'Tenant A',
            businessType: 'retail',
        });
        const userB = await request(app).post('/api/v1/auth/register').send({
            name: 'User B',
            email: 'b@dash.in',
            password: 'Password123',
            businessName: 'Tenant B',
            businessType: 'retail',
        });
        const tokenA = userA.body.data.accessToken;
        const businessBId = userB.body.data.memberships[0].businessId;
        const dashRes = await request(app)
            .get(`/api/v1/businesses/${businessBId}/dashboard`)
            .set('Authorization', `Bearer ${tokenA}`);
        expect(dashRes.status).toBe(403);
        expect(dashRes.body.error.code).toBe('TENANT_ACCESS_DENIED');
        const branchRes = await request(app)
            .get(`/api/v1/businesses/${businessBId}/branches`)
            .set('Authorization', `Bearer ${tokenA}`);
        expect(branchRes.status).toBe(403);
    });
});
