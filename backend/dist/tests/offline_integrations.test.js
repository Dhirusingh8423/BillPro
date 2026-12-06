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
describe('BillPro Phase 12 — Offline Sync, Conflicts & Integrations', () => {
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
    it('syncs valid offline drafts, prevents duplicate sync, and flags stock conflicts', async () => {
        const reg = await request(app).post('/api/v1/auth/register').send({
            name: 'PWA Owner',
            email: 'pwa@test.in',
            password: 'Password123',
            businessName: 'PWA Store',
            businessType: 'retail',
        });
        const token = reg.body.data.accessToken;
        const businessId = reg.body.data.memberships[0].businessId;
        const prodRes = await request(app)
            .post(`/api/v1/businesses/${businessId}/products`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            name: 'Offline Test Item',
            sku: 'OFF-1',
            category: 'General',
            hsn: '847160',
            gstRate: 18,
            sellingPricePaise: 10000,
            openingStock: 3,
        })
            .expect(201);
        const productId = prodRes.body.data.product.id;
        const syncRes = await request(app)
            .post(`/api/v1/businesses/${businessId}/pos/sync-offline`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            drafts: [
                {
                    localDraftId: 'draft-1',
                    idempotencyKey: 'offline-draft-1',
                    payments: [{ mode: 'Cash', amountPaise: 23600 }],
                    items: [{ productId, qty: 2 }],
                },
                {
                    localDraftId: 'draft-2',
                    idempotencyKey: 'offline-draft-2',
                    payments: [{ mode: 'Cash', amountPaise: 59000 }],
                    items: [{ productId, qty: 5 }],
                },
            ],
        })
            .expect(200);
        const results = syncRes.body.data.results;
        expect(results[0].status).toBe('synced');
        expect(results[1].status).toBe('conflict');
        expect(results[1].error).toContain('Insufficient stock');
        // Re-submitting draft-1 must be idempotent (no second stock deduction)
        const replayRes = await request(app)
            .post(`/api/v1/businesses/${businessId}/pos/sync-offline`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            drafts: [
                {
                    localDraftId: 'draft-1',
                    idempotencyKey: 'offline-draft-1',
                    payments: [{ mode: 'Cash', amountPaise: 23600 }],
                    items: [{ productId, qty: 2 }],
                },
            ],
        })
            .expect(200);
        expect(replayRes.body.data.results[0].idempotentReplay).toBe(true);
        const prodAfter = await request(app)
            .get(`/api/v1/businesses/${businessId}/products`)
            .set('Authorization', `Bearer ${token}`)
            .expect(200);
        expect(prodAfter.body.data.products[0].stock).toBe(1);
    });
    it('configures integrations without exposing secrets and rejects unconfigured email dispatch', async () => {
        const reg = await request(app).post('/api/v1/auth/register').send({
            name: 'Int Owner',
            email: 'int@test.in',
            password: 'Password123',
            businessName: 'Int Store',
            businessType: 'retail',
        });
        const token = reg.body.data.accessToken;
        const businessId = reg.body.data.memberships[0].businessId;
        await request(app)
            .put(`/api/v1/businesses/${businessId}/integrations/gst_portal`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            enabled: true,
            settings: { gspProvider: 'ClearTax' },
            apiKey: 'super_secret_gsp_key',
        })
            .expect(200);
        const listRes = await request(app)
            .get(`/businesses/${businessId}/integrations`.replace('/businesses', '/api/v1/businesses'))
            .set('Authorization', `Bearer ${token}`)
            .expect(200);
        const gstCfg = listRes.body.data.integrations.find((i) => i.provider === 'gst_portal');
        expect(gstCfg.enabled).toBe(true);
        expect(gstCfg.hasSecretConfigured).toBe(true);
        expect(JSON.stringify(gstCfg)).not.toContain('super_secret_gsp_key');
        // Create an invoice and test WhatsApp share + unconfigured Email rejection
        const invRes = await request(app)
            .post(`/api/v1/businesses/${businessId}/invoices`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            invoiceType: 'tax_invoice',
            customerName: 'Share Buyer',
            paidPaise: 11800,
            items: [{ name: 'Item A', hsn: '8471', qty: 1, unitPricePaise: 10000, gstRate: 18 }],
        })
            .expect(201);
        const invoiceId = invRes.body.data.invoice.id;
        const waRes = await request(app)
            .post(`/api/v1/businesses/${businessId}/integrations/share-invoice`)
            .set('Authorization', `Bearer ${token}`)
            .send({ invoiceId, channel: 'whatsapp', recipient: '+919820144210' })
            .expect(200);
        expect(waRes.body.data.shareUrl).toContain('https://wa.me/');
        const emailRes = await request(app)
            .post(`/api/v1/businesses/${businessId}/integrations/share-invoice`)
            .set('Authorization', `Bearer ${token}`)
            .send({ invoiceId, channel: 'email', recipient: 'buyer@test.in' });
        expect(emailRes.status).toBe(400);
        expect(emailRes.body.error.code).toBe('INTEGRATION_NOT_CONFIGURED');
    });
});
