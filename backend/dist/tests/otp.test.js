import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { resetEnvCache } from '../config/env.js';
import { OtpQuota } from '../models/OtpQuota.js';
let mongo;
let app;
beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_ACCESS_SECRET = 'test_access_secret_at_least_32_characters_long_123';
    process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_at_least_32_characters_long_456';
    process.env.BCRYPT_ROUNDS = '4';
    process.env.BREVO_API_KEY = '';
    resetEnvCache();
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());
    app = createApp();
});
beforeEach(async () => {
    const collections = await mongoose.connection.db.collections();
    for (const col of collections) {
        await col.deleteMany({});
    }
});
afterAll(async () => {
    await mongoose.disconnect();
    await mongo.stop();
});
describe('BillPro Brevo Email OTP Verification & Rate Limiting', () => {
    it('verifies email OTP for registration and supports passwordless OTP login', async () => {
        // 1. Send registration OTP
        const sendReg = await request(app)
            .post('/api/v1/auth/otp/send')
            .send({ email: 'otp-owner@test.in', purpose: 'register' })
            .expect(200);
        expect(sendReg.body.data.remainingOtps).toBe(1);
        const regCode = sendReg.body.data.devPreviewCode;
        expect(regCode).toMatch(/^[0-9]{6}$/);
        // 2. Verify registration OTP -> returns verificationToken
        const verifyReg = await request(app)
            .post('/api/v1/auth/otp/verify')
            .send({ email: 'otp-owner@test.in', purpose: 'register', code: regCode })
            .expect(200);
        expect(verifyReg.body.data.verified).toBe(true);
        const verificationToken = verifyReg.body.data.verificationToken;
        // 3. Complete registration using otpVerificationToken
        await request(app)
            .post('/api/v1/auth/register')
            .send({
            name: 'OTP Owner',
            email: 'otp-owner@test.in',
            password: 'Password123',
            businessName: 'OTP Store',
            businessType: 'retail',
            otpVerificationToken: verificationToken,
        })
            .expect(201);
        // Clear cooldown in test to simulate waiting 45s for 2nd OTP
        await OtpQuota.updateOne({ email: 'otp-owner@test.in' }, { $set: { lastSentAt: new Date(Date.now() - 60_000) } });
        // 4. Send login OTP (2nd OTP for this user)
        const sendLogin = await request(app)
            .post('/api/v1/auth/otp/send')
            .send({ email: 'otp-owner@test.in', purpose: 'login' })
            .expect(200);
        expect(sendLogin.body.data.remainingOtps).toBe(0);
        const loginCode = sendLogin.body.data.devPreviewCode;
        // 5. Login with Email OTP
        const otpLogin = await request(app)
            .post('/api/v1/auth/otp/login')
            .send({ email: 'otp-owner@test.in', code: loginCode })
            .expect(200);
        expect(otpLogin.body.data.accessToken).toBeTruthy();
        expect(otpLogin.body.data.user.email).toBe('otp-owner@test.in');
    });
    it('enforces 45s cooldown and blocks more than 2 OTP requests per user', async () => {
        await request(app)
            .post('/api/v1/auth/otp/send')
            .send({ email: 'limited@test.in', purpose: 'login' })
            .expect(200);
        // Immediate 2nd request hits 45s cooldown
        const cooldownRes = await request(app)
            .post('/api/v1/auth/otp/send')
            .send({ email: 'limited@test.in', purpose: 'login' })
            .expect(429);
        expect(cooldownRes.body.error.code).toBe('OTP_COOLDOWN');
        // Simulate 60s passing -> 2nd OTP succeeds
        await OtpQuota.updateOne({ email: 'limited@test.in' }, { $set: { lastSentAt: new Date(Date.now() - 60_000) } });
        const secondRes = await request(app)
            .post('/api/v1/auth/otp/send')
            .send({ email: 'limited@test.in', purpose: 'login' })
            .expect(200);
        expect(secondRes.body.data.remainingOtps).toBe(0);
        // Even after waiting 60s, 3rd OTP is strictly blocked (max 2 per user)
        await OtpQuota.updateOne({ email: 'limited@test.in' }, { $set: { lastSentAt: new Date(Date.now() - 60_000) } });
        const thirdRes = await request(app)
            .post('/api/v1/auth/otp/send')
            .send({ email: 'limited@test.in', purpose: 'login' })
            .expect(429);
        expect(thirdRes.body.error.code).toBe('OTP_LIMIT_EXCEEDED');
    });
    it('locks OTP after 5 failed verification attempts', async () => {
        await request(app)
            .post('/api/v1/auth/otp/send')
            .send({ email: 'brute@test.in', purpose: 'login' })
            .expect(200);
        for (let i = 0; i < 5; i++) {
            await request(app)
                .post('/api/v1/auth/otp/verify')
                .send({ email: 'brute@test.in', purpose: 'login', code: '000000' })
                .expect(400);
        }
        const lockedRes = await request(app)
            .post('/api/v1/auth/otp/verify')
            .send({ email: 'brute@test.in', purpose: 'login', code: '000000' })
            .expect(429);
        expect(lockedRes.body.error.code).toBe('OTP_ATTEMPTS_EXCEEDED');
    });
});
