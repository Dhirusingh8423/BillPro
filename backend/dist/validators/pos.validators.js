import { z } from 'zod';
export const checkoutItemSchema = z.object({
    productId: z.string().min(1),
    qty: z.coerce.number().int().min(1),
    unitPricePaise: z.coerce.number().int().min(0).optional(),
    discountPercent: z.coerce.number().min(0).max(100).default(0),
});
export const paymentSplitSchema = z.object({
    mode: z.enum(['Cash', 'UPI', 'Card', 'Bank Transfer']),
    amountPaise: z.coerce.number().int().min(0),
    reference: z.string().trim().max(120).optional(),
});
export const posCheckoutSchema = z.object({
    idempotencyKey: z.string().trim().min(8).max(120).optional(),
    branchId: z.string().optional(),
    warehouseId: z.string().optional(),
    customerId: z.string().optional().nullable(),
    discountPercent: z.coerce.number().min(0).max(100).default(0),
    applyRoundOff: z.boolean().default(true),
    finalize: z.boolean().default(true),
    allowCreditSale: z.boolean().default(false),
    dueDays: z.coerce.number().int().min(0).default(7),
    payments: z.array(paymentSplitSchema).default([]),
    items: z.array(checkoutItemSchema).min(1, 'Cart must contain at least one item'),
});
export const holdCartSchema = z.object({
    branchId: z.string().optional(),
    label: z.string().trim().min(1, 'Label is required').max(80),
    customerId: z.string().optional().nullable(),
    discountPercent: z.coerce.number().min(0).max(100).default(0),
    items: z
        .array(z.object({
        productId: z.string().min(1),
        name: z.string().min(1),
        sku: z.string().min(1),
        qty: z.coerce.number().int().min(1),
        unitPricePaise: z.coerce.number().int().min(0),
        gstRate: z.coerce.number().min(0),
    }))
        .min(1),
});
