import { z } from 'zod';
export const createPurchaseSchema = z.object({
    purchaseType: z.enum(['purchase_order', 'purchase_bill', 'grn']).default('purchase_bill'),
    supplierId: z.string().min(1, 'Supplier is required'),
    warehouseId: z.string().optional(),
    supplierInvoiceNo: z.string().trim().max(80).optional(),
    discountPercent: z.coerce.number().min(0).max(100).default(0),
    confirmGoodsReceipt: z.boolean().default(true),
    dueDays: z.coerce.number().int().min(0).default(30),
    paidPaise: z.coerce.number().int().min(0).default(0),
    paymentMode: z.enum(['Cash', 'UPI', 'Card', 'Bank Transfer']).default('Bank Transfer'),
    notes: z.string().trim().max(400).optional(),
    items: z
        .array(z.object({
        productId: z.string().min(1),
        qty: z.coerce.number().int().min(1),
        damagedQty: z.coerce.number().int().min(0).default(0),
        unitCostPaise: z.coerce.number().int().min(0),
        gstRate: z.coerce.number().refine((v) => [0, 5, 12, 18, 28].includes(v), 'Invalid GST slab').default(18),
    }))
        .min(1, 'At least one purchase item is required'),
});
export const receivePurchaseSchema = z.object({
    supplierInvoiceNo: z.string().trim().max(80).optional(),
    damagedByProductId: z.record(z.string(), z.coerce.number().int().min(0)).optional(),
});
export const purchaseReturnSchema = z.object({
    reason: z.string().trim().min(2).max(300).default('Damaged / Returned to supplier'),
    items: z
        .array(z.object({
        productId: z.string().min(1),
        qty: z.coerce.number().int().min(1),
    }))
        .min(1),
});
export const recordSupplierPaymentSchema = z.object({
    amountPaise: z.coerce.number().int().positive('Payment amount must be greater than 0'),
    mode: z.enum(['Cash', 'UPI', 'Card', 'Bank Transfer']),
    reference: z.string().trim().max(120).optional(),
});
