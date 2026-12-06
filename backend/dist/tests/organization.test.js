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
describe('BillPro Phase 3 — Business, Branch, Employee & RBAC Security', () => {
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
    it('updates business profile, GST, invoice settings, modules, and validates logo uploads', async () => {
        const reg = await request(app).post('/api/v1/auth/register').send({
            name: 'Owner One',
            email: 'owner@org.in',
            password: 'Password123',
            businessName: 'Org Mart',
            businessType: 'retail',
        });
        const token = reg.body.data.accessToken;
        const businessId = reg.body.data.memberships[0].businessId;
        const patchRes = await request(app)
            .patch(`/api/v1/businesses/${businessId}/profile`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            legalName: 'Org Mart Retail Pvt Ltd',
            gstRegistered: true,
            gstin: '27AABCU9603R1ZM',
            invoiceSettings: { prefix: 'OM', nextNumber: 101, showLogo: true },
            financialYearStartMonth: 4,
            modules: { restaurantPos: true, hr: true },
        });
        expect(patchRes.status).toBe(200);
        expect(patchRes.body.data.profile.gstin).toBe('27AABCU9603R1ZM');
        expect(patchRes.body.data.profile.stateCode).toBe('27');
        expect(patchRes.body.data.profile.invoiceSettings.prefix).toBe('OM');
        expect(patchRes.body.data.profile.modules.restaurantPos).toBe(true);
        // Rejects invalid/SVG logo payload
        const badLogo = await request(app)
            .post(`/api/v1/businesses/${businessId}/logo`)
            .set('Authorization', `Bearer ${token}`)
            .send({ dataUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=' });
        expect(badLogo.status).toBe(400);
        // Accepts valid PNG base64 logo
        const goodLogo = await request(app)
            .post(`/api/v1/businesses/${businessId}/logo`)
            .set('Authorization', `Bearer ${token}`)
            .send({ dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==' });
        expect(goodLogo.status).toBe(200);
        expect(goodLogo.body.data.logoUrl).toContain('data:image/png;base64');
    });
    it('enforces custom role permissions, branch restrictions, employee deactivation, and audit logs', async () => {
        const reg = await request(app).post('/api/v1/auth/register').send({
            name: 'Owner Two',
            email: 'owner2@org.in',
            password: 'Password123',
            businessName: 'Multi Branch Co',
            businessType: 'retail',
        });
        const ownerToken = reg.body.data.accessToken;
        const businessId = reg.body.data.memberships[0].businessId;
        // Create Branch 2 (BLR)
        const branch2Res = await request(app)
            .post(`/api/v1/businesses/${businessId}/branches`)
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({ name: 'Bengaluru Outlet', code: 'BLR', address: { city: 'Bengaluru' } })
            .expect(201);
        const blrBranchId = branch2Res.body.data.branch.id;
        // Fetch HQ branch
        const branchesList = await request(app)
            .get(`/api/v1/businesses/${businessId}/branches`)
            .set('Authorization', `Bearer ${ownerToken}`)
            .expect(200);
        const hqBranch = branchesList.body.data.branches.find((b) => b.code === 'HQ');
        // Create custom Cashier role (only business.read, sales.create, sales.read)
        const roleRes = await request(app)
            .post(`/api/v1/businesses/${businessId}/roles`)
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
            name: 'Branch Cashier',
            permissions: ['business.read', 'sales.create', 'sales.read'],
            allowedModules: ['overview', 'pos', 'sales'],
        })
            .expect(201);
        const cashierRoleId = roleRes.body.data.role.id;
        // Create Employee restricted ONLY to HQ branch
        const empRes = await request(app)
            .post(`/api/v1/businesses/${businessId}/employees`)
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({
            name: 'Cashier Priya',
            email: 'priya@org.in',
            password: 'Password123',
            roleId: cashierRoleId,
            branchIds: [hqBranch.id],
        })
            .expect(201);
        const membershipId = empRes.body.data.membershipId;
        // Login as Cashier Priya
        const empLogin = await request(app)
            .post('/api/v1/auth/login')
            .send({ email: 'priya@org.in', password: 'Password123' })
            .expect(200);
        const empToken = empLogin.body.data.accessToken;
        // 1. Cashier CAN access HQ dashboard
        await request(app)
            .get(`/api/v1/businesses/${businessId}/dashboard?branchId=${hqBranch.id}`)
            .set('Authorization', `Bearer ${empToken}`)
            .expect(200);
        // 2. Cashier CANNOT access BLR branch dashboard -> BRANCH_ACCESS_DENIED
        const forbiddenBranch = await request(app)
            .get(`/api/v1/businesses/${businessId}/dashboard?branchId=${blrBranchId}`)
            .set('Authorization', `Bearer ${empToken}`);
        expect(forbiddenBranch.status).toBe(403);
        expect(forbiddenBranch.body.error.code).toBe('BRANCH_ACCESS_DENIED');
        // 3. Cashier CANNOT update business settings -> PERMISSION_DENIED
        const forbiddenSettings = await request(app)
            .patch(`/api/v1/businesses/${businessId}/profile`)
            .set('Authorization', `Bearer ${empToken}`)
            .send({ name: 'Hacked Name' });
        expect(forbiddenSettings.status).toBe(403);
        expect(forbiddenSettings.body.error.code).toBe('PERMISSION_DENIED');
        // 4. Owner deactivates Priya -> access immediately blocked
        await request(app)
            .patch(`/api/v1/businesses/${businessId}/employees/${membershipId}`)
            .set('Authorization', `Bearer ${ownerToken}`)
            .send({ status: 'revoked' })
            .expect(200);
        const revokedAccess = await request(app)
            .get(`/api/v1/businesses/${businessId}/dashboard`)
            .set('Authorization', `Bearer ${empToken}`);
        expect(revokedAccess.status).toBe(403);
        expect(revokedAccess.body.error.code).toBe('TENANT_ACCESS_DENIED');
        // 5. Owner can view Priya's audit activity history
        const activityRes = await request(app)
            .get(`/api/v1/businesses/${businessId}/employees/${membershipId}/activity`)
            .set('Authorization', `Bearer ${ownerToken}`)
            .expect(200);
        expect(activityRes.body.data.activity.length).toBeGreaterThanOrEqual(2);
    });
});
