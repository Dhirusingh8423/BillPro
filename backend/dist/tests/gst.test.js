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
import { calculateGstLine, getIndianFinancialYearCode } from '../services/gst.service.js';
let mongod;
let app;
describe('BillPro Phase 7 — Indian GST Engine & Invoice Lifecycle', () => {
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
    describe('Pure GST Calculation Engine', () => {
        it('computes intra-state CGST + SGST, inter-state IGST, tax-inclusive, Cess, and Bill of Supply', () => {
            // Intra-state 18% exclusive
            const intra = calculateGstLine({
                unitPricePaise: 100000,
                qty: 1,
                gstRate: 18,
                isInterState: false,
                invoiceType: 'tax_invoice',
            });
            expect(intra.taxablePaise).toBe(100000);
            expect(intra.cgstPaise).toBe(9000);
            expect(intra.sgstPaise).toBe(9000);
            expect(intra.igstPaise).toBe(0);
            expect(intra.lineTotalPaise).toBe(118000);
            // Inter-state 18% + 12% Cess
            const inter = calculateGstLine({
                unitPricePaise: 100000,
                qty: 1,
                gstRate: 18,
                cessRate: 12,
                isInterState: true,
                invoiceType: 'tax_invoice',
            });
            expect(inter.igstPaise).toBe(18000);
            expect(inter.cessPaise).toBe(12000);
            expect(inter.lineTotalPaise).toBe(130000);
            // Tax-inclusive ₹1,180.00 @ 18% -> ₹1,000 taxable + ₹180 GST
            const incl = calculateGstLine({
                unitPricePaise: 118000,
                qty: 1,
                gstRate: 18,
                taxInclusive: true,
                isInterState: false,
                invoiceType: 'tax_invoice',
            });
            expect(incl.taxablePaise).toBe(100000);
            expect(incl.cgstPaise).toBe(9000);
            expect(incl.sgstPaise).toBe(9000);
            // Bill of Supply -> zero GST
            const bos = calculateGstLine({
                unitPricePaise: 50000,
                qty: 2,
                gstRate: 18,
                isInterState: false,
                invoiceType: 'bill_of_supply',
            });
            expect(bos.totalGstPaise).toBe(0);
            expect(bos.lineTotalPaise).toBe(100000);
            // Indian FY code
            expect(getIndianFinancialYearCode(new Date('2026-12-05'), 4)).toBe('26-27');
            expect(getIndianFinancialYearCode(new Date('2026-02-15'), 4)).toBe('25-26');
        });
    });
    describe('GST Invoices, Financial-Year Numbering, Returns & Cancellation', () => {
        it('issues FY-numbered inter-state Tax Invoice, records payment, issues Credit Note, and cancels invoice', async () => {
            const reg = await request(app).post('/api/v1/auth/register').send({
                name: 'GST Owner',
                email: 'gst@test.in',
                password: 'Password123',
                businessName: 'Maharashtra Exports',
                businessType: 'wholesale',
                gstin: '27AABCU9603R1ZM',
            });
            const token = reg.body.data.accessToken;
            const businessId = reg.body.data.memberships[0].businessId;
            const custRes = await request(app)
                .post(`/api/v1/businesses/${businessId}/customers`)
                .set('Authorization', `Bearer ${token}`)
                .send({
                name: 'Karnataka Buyer',
                phone: '+919845011223',
                type: 'B2B',
                gstin: '29AADCK4412E1Z5',
            })
                .expect(201);
            const customerId = custRes.body.data.customer.id;
            // Inter-state Tax Invoice (Supplier 27 -> PoS 29)
            const invRes = await request(app)
                .post(`/api/v1/businesses/${businessId}/invoices`)
                .set('Authorization', `Bearer ${token}`)
                .send({
                invoiceType: 'tax_invoice',
                customerId,
                placeOfSupplyCode: '29',
                reverseCharge: false,
                paidPaise: 0,
                items: [
                    {
                        name: 'Industrial Motor',
                        hsn: '850110',
                        qty: 1,
                        unitPricePaise: 1000000,
                        gstRate: 18,
                        cessRate: 0,
                    },
                ],
            })
                .expect(201);
            const invoice = invRes.body.data.invoice;
            expect(invoice.invoiceNo).toContain('/0001');
            expect(invoice.igstPaise).toBe(180000);
            expect(invoice.cgstPaise).toBe(0);
            expect(invoice.totalPaise).toBe(1180000);
            expect(invoice.status).toBe('Pending');
            // Record full payment -> Paid
            const payRes = await request(app)
                .post(`/api/v1/businesses/${businessId}/invoices/${invoice.id}/payments`)
                .set('Authorization', `Bearer ${token}`)
                .send({ amountPaise: 1180000, mode: 'Bank Transfer' })
                .expect(200);
            expect(payRes.body.data.status).toBe('Paid');
            expect(payRes.body.data.balanceDuePaise).toBe(0);
            // Issue Credit Note via Return
            const retRes = await request(app)
                .post(`/api/v1/businesses/${businessId}/invoices/${invoice.id}/return`)
                .set('Authorization', `Bearer ${token}`)
                .send({
                reason: 'Defective motor',
                items: [{ name: 'Industrial Motor', qty: 1 }],
            })
                .expect(201);
            expect(retRes.body.data.creditNote.invoiceNo).toContain('CN/');
            expect(retRes.body.data.creditNote.linkedInvoiceNo).toBe(invoice.invoiceNo);
            // Cancel invoice
            const cancelRes = await request(app)
                .post(`/api/v1/businesses/${businessId}/invoices/${invoice.id}/cancel`)
                .set('Authorization', `Bearer ${token}`)
                .send({ reason: 'Order voided' })
                .expect(200);
            expect(cancelRes.body.data.status).toBe('Cancelled');
        });
    });
});
