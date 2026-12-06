import crypto from 'node:crypto';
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
import { resetEnvCache } from '../config/env.js';
import { User } from '../models/User.js';
let mongod;
let app;
function signWebhook(body) {
    return crypto
        .createHmac('sha256', process.env.BILLING_WEBHOOK_SECRET)
        .update(JSON.stringify(body))
        .digest('hex');
}
describe('BillPro Phase 13 — SaaS Subscriptions, Webhooks & Super Admin', () => {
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
    it('requires verified webhook signature for plan activation, enforces idempotency, and enforces plan limits', async () => {
        const reg = await request(app).post('/api/v1/auth/register').send({
            name: 'SaaS Owner',
            email: 'saas@test.in',
            password: 'Password123',
            businessName: 'SaaS Store',
            businessType: 'retail',
        });
        const token = reg.body.data.accessToken;
        const businessId = reg.body.data.memberships[0].businessId;
        // 1. Free plan allows max 2 branches (HQ + 1 new branch) -> 3rd branch must fail
        await request(app)
            .post(`/api/v1/businesses/${businessId}/branches`)
            .set('Authorization', `Bearer ${token}`)
            .send({ name: 'Branch 2', code: 'BR2' })
            .expect(201);
        const limitHit = await request(app)
            .post(`/api/v1/businesses/${businessId}/branches`)
            .set('Authorization', `Bearer ${token}`)
            .send({ name: 'Branch 3', code: 'BR3' });
        expect(limitHit.status).toBe(403);
        expect(limitHit.body.error.code).toBe('PLAN_LIMIT_EXCEEDED');
        // 2. Initiating checkout does NOT activate plan yet
        const checkout = await request(app)
            .post(`/api/v1/businesses/${businessId}/subscription/checkout`)
            .set('Authorization', `Bearer ${token}`)
            .send({ planSlug: 'professional', billingCycle: 'monthly' })
            .expect(201);
        expect(checkout.body.data.status).toBe('awaiting_webhook_confirmation');
        const webhookBody = {
            eventId: 'evt_rzp_001',
            provider: 'razorpay',
            eventType: 'subscription.payment_succeeded',
            businessId,
            planSlug: 'professional',
            billingCycle: 'monthly',
            amountPaise: 249900,
        };
        // Invalid signature rejected
        const badSig = await request(app)
            .post('/api/v1/webhooks/billing')
            .set('x-billpro-signature', 'deadbeef')
            .send(webhookBody);
        expect(badSig.status).toBe(401);
        expect(badSig.body.error.code).toBe('INVALID_WEBHOOK_SIGNATURE');
        // Valid signature activates plan
        const goodSig = await request(app)
            .post('/api/v1/webhooks/billing')
            .set('x-billpro-signature', signWebhook(webhookBody))
            .send(webhookBody)
            .expect(200);
        expect(goodSig.body.data.idempotentReplay).toBe(false);
        expect(goodSig.body.data.status).toBe('active');
        // Duplicate webhook eventId is idempotent
        const replay = await request(app)
            .post('/api/v1/webhooks/billing')
            .set('x-billpro-signature', signWebhook(webhookBody))
            .send(webhookBody)
            .expect(200);
        expect(replay.body.data.idempotentReplay).toBe(true);
        // Now Branch 3 succeeds under Professional plan!
        await request(app)
            .post(`/api/v1/businesses/${businessId}/branches`)
            .set('Authorization', `Bearer ${token}`)
            .send({ name: 'Branch 3', code: 'BR3' })
            .expect(201);
    });
    it('enforces Super Admin authorization and supports business suspension', async () => {
        const reg = await request(app).post('/api/v1/auth/register').send({
            name: 'Regular Owner',
            email: 'regular@test.in',
            password: 'Password123',
            businessName: 'Regular Biz',
            businessType: 'retail',
        });
        const token = reg.body.data.accessToken;
        const userId = reg.body.data.user.id;
        const businessId = reg.body.data.memberships[0].businessId;
        // Regular owner blocked from /admin/overview
        const blocked = await request(app)
            .get('/api/v1/admin/overview')
            .set('Authorization', `Bearer ${token}`);
        expect(blocked.status).toBe(403);
        expect(blocked.body.error.code).toBe('SUPER_ADMIN_REQUIRED');
        // Promote user to Super Admin
        await User.updateOne({ _id: userId }, { $set: { isSuperAdmin: true } });
        const overview = await request(app)
            .get('/api/v1/admin/overview')
            .set('Authorization', `Bearer ${token}`)
            .expect(200);
        expect(overview.body.data.kpis.totalBusinesses).toBe(1);
        // Suspend business
        const suspend = await request(app)
            .patch(`/api/v1/admin/businesses/${businessId}/status`)
            .set('Authorization', `Bearer ${token}`)
            .send({ isActive: false, reason: 'Policy review' })
            .expect(200);
        expect(suspend.body.data.isActive).toBe(false);
    });
});
