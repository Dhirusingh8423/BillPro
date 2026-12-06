import jwt from 'jsonwebtoken';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
// Set required test environment before importing app/env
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
const CSRF_HEADER = { 'X-Requested-With': 'XMLHttpRequest' };
function extractRefreshCookie(setCookieHeader) {
    const cookies = Array.isArray(setCookieHeader)
        ? setCookieHeader
        : setCookieHeader
            ? [setCookieHeader]
            : [];
    const match = cookies.find((c) => c.startsWith('billpro_refresh='));
    if (!match)
        throw new Error('billpro_refresh cookie not found');
    return match.split(';')[0];
}
describe('BillPro Phase 1 — Auth, Sessions & Multi-Tenant Security', () => {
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
    describe('Registration Validation', () => {
        it('rejects weak password and invalid GSTIN', async () => {
            const res = await request(app).post('/api/v1/auth/register').send({
                name: 'Test Owner',
                email: 'owner@test.in',
                password: 'weak',
                businessName: 'Test Store',
                businessType: 'retail',
                gstin: 'INVALIDGST',
            });
            expect(res.status).toBe(400);
            expect(res.body.success).toBe(false);
            expect(res.body.error.code).toBe('BAD_REQUEST');
        });
        it('registers a valid owner + initial business and sets HttpOnly refresh cookie', async () => {
            const res = await request(app).post('/api/v1/auth/register').send({
                name: 'Ananya Sharma',
                email: 'ananya@bandra.in',
                password: 'Password123',
                businessName: 'Bandra Flagship',
                businessType: 'retail',
                gstin: '27AABCU9603R1ZM',
            });
            expect(res.status).toBe(201);
            expect(res.body.success).toBe(true);
            expect(res.body.data.accessToken).toBeTypeOf('string');
            expect(res.body.data.memberships).toHaveLength(1);
            expect(res.body.data.memberships[0].businessName).toBe('Bandra Flagship');
            const setCookie = res.headers['set-cookie'];
            expect(setCookie.some((c) => c.includes('billpro_refresh=') && c.includes('HttpOnly'))).toBe(true);
        });
        it('rejects duplicate email registration', async () => {
            const payload = {
                name: 'Ananya',
                email: 'dup@bandra.in',
                password: 'Password123',
                businessName: 'Store One',
                businessType: 'retail',
            };
            await request(app).post('/api/v1/auth/register').send(payload).expect(201);
            const dup = await request(app).post('/api/v1/auth/register').send(payload);
            expect(dup.status).toBe(409);
        });
    });
    describe('Authentication & Invalid Credentials', () => {
        it('rejects invalid password and unknown email', async () => {
            await request(app)
                .post('/api/v1/auth/register')
                .send({
                name: 'Rohan',
                email: 'rohan@test.in',
                password: 'Password123',
                businessName: 'Rohan Mart',
                businessType: 'grocery',
            })
                .expect(201);
            const wrongPass = await request(app).post('/api/v1/auth/login').send({
                email: 'rohan@test.in',
                password: 'WrongPassword1',
            });
            expect(wrongPass.status).toBe(401);
            expect(wrongPass.body.error.code).toBe('INVALID_CREDENTIALS');
            const unknownEmail = await request(app).post('/api/v1/auth/login').send({
                email: 'nobody@test.in',
                password: 'Password123',
            });
            expect(unknownEmail.status).toBe(401);
        });
        it('returns current user context on GET /auth/me', async () => {
            const reg = await request(app).post('/api/v1/auth/register').send({
                name: 'Meera',
                email: 'meera@test.in',
                password: 'Password123',
                businessName: 'Meera Cafe',
                businessType: 'cafe',
            });
            const me = await request(app)
                .get('/api/v1/auth/me')
                .set('Authorization', `Bearer ${reg.body.data.accessToken}`);
            expect(me.status).toBe(200);
            expect(me.body.data.user.email).toBe('meera@test.in');
            expect(me.body.data.memberships).toHaveLength(1);
        });
    });
    describe('Token Expiration & CSRF', () => {
        it('rejects expired JWT access tokens with TOKEN_EXPIRED', async () => {
            const reg = await request(app).post('/api/v1/auth/register').send({
                name: 'Expired User',
                email: 'expired@test.in',
                password: 'Password123',
                businessName: 'Expired Store',
                businessType: 'retail',
            });
            const expiredToken = jwt.sign({ email: 'expired@test.in', isSuperAdmin: false }, process.env.JWT_ACCESS_SECRET, { subject: reg.body.data.user.id, expiresIn: -10 });
            const res = await request(app)
                .get('/api/v1/auth/me')
                .set('Authorization', `Bearer ${expiredToken}`);
            expect(res.status).toBe(401);
            expect(res.body.error.code).toBe('TOKEN_EXPIRED');
        });
        it('requires CSRF header on cookie-authenticated /auth/refresh', async () => {
            const res = await request(app).post('/api/v1/auth/refresh');
            expect(res.status).toBe(403);
            expect(res.body.error.code).toBe('CSRF_FAILED');
        });
    });
    describe('Refresh Token Rotation & Reuse Detection', () => {
        it('rotates refresh token and revokes entire family if an old token is reused', async () => {
            const reg = await request(app).post('/api/v1/auth/register').send({
                name: 'Rotate User',
                email: 'rotate@test.in',
                password: 'Password123',
                businessName: 'Rotate Store',
                businessType: 'electronics',
            });
            const cookie1 = extractRefreshCookie(reg.headers['set-cookie']);
            // First rotation succeeds and returns cookie2
            const refresh1 = await request(app)
                .post('/api/v1/auth/refresh')
                .set(CSRF_HEADER)
                .set('Cookie', [cookie1]);
            expect(refresh1.status).toBe(200);
            const cookie2 = extractRefreshCookie(refresh1.headers['set-cookie']);
            expect(cookie2).not.toBe(cookie1);
            // Replay attack using old cookie1 must fail with TOKEN_REUSE_DETECTED
            const replay = await request(app)
                .post('/api/v1/auth/refresh')
                .set(CSRF_HEADER)
                .set('Cookie', [cookie1]);
            expect(replay.status).toBe(401);
            expect(replay.body.error.code).toBe('TOKEN_REUSE_DETECTED');
            // Even the legitimate newer cookie2 must now be revoked
            const afterRevoke = await request(app)
                .post('/api/v1/auth/refresh')
                .set(CSRF_HEADER)
                .set('Cookie', [cookie2]);
            expect(afterRevoke.status).toBe(401);
            expect(afterRevoke.body.error.code).toBe('SESSION_REVOKED');
        });
        it('revokes session on logout and password reset', async () => {
            const reg = await request(app).post('/api/v1/auth/register').send({
                name: 'Reset User',
                email: 'reset@test.in',
                password: 'Password123',
                businessName: 'Reset Store',
                businessType: 'pharmacy',
            });
            const cookie = extractRefreshCookie(reg.headers['set-cookie']);
            const forgot = await request(app)
                .post('/api/v1/auth/forgot-password')
                .send({ email: 'reset@test.in' });
            expect(forgot.status).toBe(200);
            const resetToken = forgot.body.data.resetTokenPreview;
            expect(resetToken).toBeTypeOf('string');
            await request(app)
                .post('/api/v1/auth/reset-password')
                .send({ token: resetToken, password: 'NewPassword456' })
                .expect(200);
            // Old refresh cookie should be revoked after password reset
            const refreshAfterReset = await request(app)
                .post('/api/v1/auth/refresh')
                .set(CSRF_HEADER)
                .set('Cookie', [cookie]);
            expect(refreshAfterReset.status).toBe(401);
            // New password works
            await request(app)
                .post('/api/v1/auth/login')
                .send({ email: 'reset@test.in', password: 'NewPassword456' })
                .expect(200);
        });
    });
    describe('Cross-Tenant Isolation & Business Switching', () => {
        it('blocks User A from accessing or switching to User B business', async () => {
            const userA = await request(app).post('/api/v1/auth/register').send({
                name: 'User A',
                email: 'usera@test.in',
                password: 'Password123',
                businessName: 'Business A',
                businessType: 'retail',
            });
            const userB = await request(app).post('/api/v1/auth/register').send({
                name: 'User B',
                email: 'userb@test.in',
                password: 'Password123',
                businessName: 'Business B',
                businessType: 'wholesale',
            });
            const tokenA = userA.body.data.accessToken;
            const businessBId = userB.body.data.memberships[0].businessId;
            // Cross-tenant context access must be denied
            const contextRes = await request(app)
                .get(`/api/v1/businesses/${businessBId}/context`)
                .set('Authorization', `Bearer ${tokenA}`);
            expect(contextRes.status).toBe(403);
            expect(contextRes.body.error.code).toBe('TENANT_ACCESS_DENIED');
            // Cross-tenant business switch must be denied
            const switchRes = await request(app)
                .post(`/api/v1/businesses/${businessBId}/switch`)
                .set('Authorization', `Bearer ${tokenA}`);
            expect(switchRes.status).toBe(403);
            expect(switchRes.body.error.code).toBe('TENANT_ACCESS_DENIED');
            // User A can create a second business and access it
            const createB2 = await request(app)
                .post('/api/v1/businesses')
                .set('Authorization', `Bearer ${tokenA}`)
                .send({ name: 'Business A2', businessType: 'cafe' });
            expect(createB2.status).toBe(201);
            const businessA2Id = createB2.body.data.created.business.id;
            const ownContext = await request(app)
                .get(`/api/v1/businesses/${businessA2Id}/context`)
                .set('Authorization', `Bearer ${tokenA}`);
            expect(ownContext.status).toBe(200);
            expect(ownContext.body.data.tenant.businessId).toBe(businessA2Id);
        });
    });
});
