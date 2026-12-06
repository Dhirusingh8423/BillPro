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
describe('BillPro Phase 5 — CRM, Suppliers, Ledgers & Tenant Isolation', () => {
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
    it('creates customers and suppliers with opening ledgers, detects duplicates, and supports bulk import', async () => {
        const reg = await request(app).post('/api/v1/auth/register').send({
            name: 'CRM Owner',
            email: 'crm@test.in',
            password: 'Password123',
            businessName: 'CRM Traders',
            businessType: 'wholesale',
        });
        const token = reg.body.data.accessToken;
        const businessId = reg.body.data.memberships[0].businessId;
        // Create Customer with ₹5,000.00 opening balance (500000 paise)
        const custRes = await request(app)
            .post(`/api/v1/businesses/${businessId}/customers`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            name: 'Aarav Retail',
            phone: '+919820144210',
            type: 'B2B',
            category: 'Wholesale',
            gstin: '27AABCU9603R1ZM',
            creditLimitPaise: 5000000,
            openingBalancePaise: 500000,
        })
            .expect(201);
        const customerId = custRes.body.data.customer.id;
        // Duplicate phone or GSTIN must be rejected
        await request(app)
            .post(`/api/v1/businesses/${businessId}/customers`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            name: 'Duplicate Retail',
            phone: '+919820144210',
            type: 'B2C',
        })
            .expect(409);
        // Bulk import skips duplicate and imports new customer
        const importCust = await request(app)
            .post(`/api/v1/businesses/${businessId}/customers/import`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            rows: [
                { name: 'Dup Row', phone: '+919820144210', type: 'B2C' },
                { name: 'Meera Nair', phone: '+919910433109', type: 'B2C', city: 'Mumbai' },
            ],
        })
            .expect(201);
        expect(importCust.body.data.importedCount).toBe(1);
        expect(importCust.body.data.skippedDuplicates).toHaveLength(1);
        // Customer statement includes opening balance ledger entry
        const stmtRes = await request(app)
            .get(`/api/v1/businesses/${businessId}/customers/${customerId}/statement`)
            .set('Authorization', `Bearer ${token}`)
            .expect(200);
        expect(stmtRes.body.data.customer.outstandingPaise).toBe(500000);
        expect(stmtRes.body.data.ledger).toHaveLength(1);
        expect(stmtRes.body.data.ledger[0].debitPaise).toBe(500000);
        // Create Supplier with ₹10,000.00 opening payable (1000000 paise)
        const supRes = await request(app)
            .post(`/api/v1/businesses/${businessId}/suppliers`)
            .set('Authorization', `Bearer ${token}`)
            .send({
            name: 'Apex Distributors',
            contactPerson: 'Vikram Mehta',
            phone: '+919811122233',
            gstin: '29AADCK4412E1Z5',
            openingBalancePaise: 1000000,
        })
            .expect(201);
        const supplierId = supRes.body.data.supplier.id;
        // Supplier statement
        const supStmt = await request(app)
            .get(`/api/v1/businesses/${businessId}/suppliers/${supplierId}/statement`)
            .set('Authorization', `Bearer ${token}`)
            .expect(200);
        expect(supStmt.body.data.supplier.outstandingPayablePaise).toBe(1000000);
        expect(supStmt.body.data.ledger).toHaveLength(1);
        expect(supStmt.body.data.ledger[0].creditPaise).toBe(1000000);
    });
    it('enforces tenant isolation on customers and suppliers', async () => {
        const userA = await request(app).post('/api/v1/auth/register').send({
            name: 'User A',
            email: 'a@party.in',
            password: 'Password123',
            businessName: 'Party A',
            businessType: 'retail',
        });
        const userB = await request(app).post('/api/v1/auth/register').send({
            name: 'User B',
            email: 'b@party.in',
            password: 'Password123',
            businessName: 'Party B',
            businessType: 'retail',
        });
        const tokenA = userA.body.data.accessToken;
        const businessBId = userB.body.data.memberships[0].businessId;
        await request(app)
            .get(`/api/v1/businesses/${businessBId}/customers`)
            .set('Authorization', `Bearer ${tokenA}`)
            .expect(403);
        await request(app)
            .get(`/api/v1/businesses/${businessBId}/suppliers`)
            .set('Authorization', `Bearer ${tokenA}`)
            .expect(403);
    });
});
