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
describe('BillPro Phase 9 — Double-Entry Accounting, Reversals & Period Locks', () => {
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
    it('enforces balanced double-entry, computes P&L/Trial Balance, supports reversals, reconciliation, and period locks', async () => {
        const reg = await request(app).post('/api/v1/auth/register').send({
            name: 'Fin Owner',
            email: 'fin@test.in',
            password: 'Password123',
            businessName: 'Fin Corp',
            businessType: 'service',
        });
        const token = reg.body.data.accessToken;
        const businessId = reg.body.data.memberships[0].businessId;
        const accRes = await request(app)
            .get(`/api/v1/businesses/${businessId}/finance/accounts`)
            .set('Authorization', `Bearer ${token}`)
            .expect(200);
        const accounts = accRes.body.data.accounts;
        const cashAcc = accounts.find((a) => a.code === '1010');
        const expAcc = accounts.find((a) => a.code === '5100');
        // 1. Unbalanced manual journal must fail
        const unbal = await request(app)
            .post(`/api/v1/businesses/${businessId}/finance/journals`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            memo: 'Unbalanced test',
            lines: [
                { accountId: expAcc.id, debitPaise: 10000, creditPaise: 0 },
                { accountId: cashAcc.id, debitPaise: 0, creditPaise: 5000 },
            ],
        });
        expect(unbal.status).toBe(400);
        expect(unbal.body.error.code).toBe('UNBALANCED_JOURNAL_ENTRY');
        // 2. Record ₹5,000.00 Income (500000 paise) and ₹1,500.00 Expense (150000 paise)
        const incRes = await request(app)
            .post(`/api/v1/businesses/${businessId}/finance/transactions`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            type: 'income',
            paymentAccountId: cashAcc.id,
            amountPaise: 500000,
            memo: 'Consulting retainer',
        })
            .expect(201);
        const expRes = await request(app)
            .post(`/api/v1/businesses/${businessId}/finance/transactions`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            type: 'expense',
            paymentAccountId: cashAcc.id,
            amountPaise: 150000,
            memo: 'Internet bill',
        })
            .expect(201);
        const rep1 = await request(app)
            .get(`/api/v1/businesses/${businessId}/finance/reports`)
            .set('Authorization', `Bearer ${token}`)
            .expect(200);
        expect(rep1.body.data.disclaimer).toContain('Unaudited');
        expect(rep1.body.data.trialBalance.isBalanced).toBe(true);
        expect(rep1.body.data.profitAndLoss.netProfitPaise).toBe(350000);
        expect(rep1.body.data.cashFlow.cashAndBankBalancePaise).toBe(350000);
        // 3. Controlled Reversal of Expense -> Net Profit & Cash return to 500000 paise
        await request(app)
            .post(`/api/v1/businesses/${businessId}/finance/journals/${expRes.body.data.entry.id}/reverse`)
            .set('Authorization', `Bearer ${token}`)
            .send({ reason: 'Duplicate entry' })
            .expect(201);
        const rep2 = await request(app)
            .get(`/api/v1/businesses/${businessId}/finance/reports`)
            .set('Authorization', `Bearer ${token}`)
            .expect(200);
        expect(rep2.body.data.trialBalance.isBalanced).toBe(true);
        expect(rep2.body.data.profitAndLoss.netProfitPaise).toBe(500000);
        expect(rep2.body.data.cashFlow.cashAndBankBalancePaise).toBe(500000);
        // 4. Bank Reconciliation toggle
        const recRes = await request(app)
            .post(`/api/v1/businesses/${businessId}/finance/journals/${incRes.body.data.entry.id}/reconcile`)
            .set('Authorization', `Bearer ${token}`)
            .expect(200);
        expect(recRes.body.data.reconciled).toBe(true);
        // 5. Financial Period Lock blocks posting on locked dates
        const todayIso = new Date().toISOString().slice(0, 10);
        await request(app)
            .post(`/api/v1/businesses/${businessId}/finance/period-lock`)
            .set('Authorization', `Bearer ${token}`)
            .send({ lockedThroughDate: todayIso, reason: 'FY Close' })
            .expect(200);
        const lockedPost = await request(app)
            .post(`/api/v1/businesses/${businessId}/finance/transactions`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            type: 'expense',
            paymentAccountId: cashAcc.id,
            amountPaise: 10000,
            memo: 'Should be blocked by lock',
        });
        expect(lockedPost.status).toBe(403);
        expect(lockedPost.body.error.code).toBe('PERIOD_LOCKED');
    });
});
