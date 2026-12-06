import { z } from 'zod';
import { INDIAN_STATE_CODES } from '../services/gst.service.js';
export const createGstInvoiceSchema = z.object({
    invoiceType: z
        .enum(['tax_invoice', 'bill_of_supply', 'proforma', 'export_invoice', 'credit_note', 'debit_note'])
        .default('tax_invoice'),
    customerId: z.string().optional().nullable(),
    customerName: z.string().trim().min(2).max(140).optional(),
    customerGstin: z.string().trim().toUpperCase().max(15).optional().or(z.literal('')),
    placeOfSupplyCode: z
        .string()
        .refine((c) => Object.prototype.hasOwnProperty.call(INDIAN_STATE_CODES, c), 'Invalid Indian state code')
        .default('27'),
    reverseCharge: z.boolean().default(false),
    linkedInvoiceId: z.string().optional().nullable(),
    dueDays: z.coerce.number().int().min(0).default(15),
    applyRoundOff: z.boolean().default(true),
    paidPaise: z.coerce.number().int().min(0).default(0),
    paymentMode: z.enum(['UPI', 'Card', 'Cash', 'Bank Transfer']).default('Bank Transfer'),
    items: z
        .array(z.object({
        productId: z.string().optional().nullable(),
        name: z.string().trim().min(1),
        category: z.string().trim().default('General'),
        hsn: z.string().trim().min(2, 'HSN/SAC code is required'),
        qty: z.coerce.number().int().min(1),
        unitPricePaise: z.coerce.number().int().min(0),
        discountPercent: z.coerce.number().min(0).max(100).default(0),
        gstRate: z.coerce.number().refine((v) => [0, 5, 12, 18, 28].includes(v), 'Invalid GST slab').default(18),
        cessRate: z.coerce.number().min(0).max(100).default(0),
        gstCategory: z.enum(['taxable', 'exempt', 'nil_rated', 'non_gst']).default('taxable'),
        taxInclusive: z.boolean().default(false),
    }))
        .min(1, 'At least one line item is required'),
});
export const cancelInvoiceSchema = z.object({
    reason: z.string().trim().min(3, 'Cancellation reason is required').max(300),
});
export const returnInvoiceSchema = z.object({
    reason: z.string().trim().min(3).max(300).default('Sales Return'),
    items: z
        .array(z.object({
        name: z.string().min(1),
        qty: z.coerce.number().int().min(1),
    }))
        .min(1),
});
export const recordInvoicePaymentSchema = z.object({
    amountPaise: z.coerce.number().int().positive('Payment amount must be greater than 0'),
    mode: z.enum(['Cash', 'UPI', 'Card', 'Bank Transfer']),
    reference: z.string().trim().max(120).optional(),
});
