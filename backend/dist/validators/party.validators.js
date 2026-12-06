import { z } from 'zod';
const addressSchema = z
    .object({
    line1: z.string().trim().max(200).optional(),
    city: z.string().trim().max(80).optional(),
    state: z.string().trim().max(80).optional(),
    pincode: z.string().trim().max(12).optional(),
})
    .optional();
const gstinSchema = z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Invalid Indian GSTIN')
    .optional()
    .or(z.literal(''));
export const createCustomerSchema = z.object({
    name: z.string().trim().min(2, 'Customer name is required').max(140),
    phone: z.string().trim().min(7, 'Phone is required').max(20),
    email: z.string().trim().email().optional().or(z.literal('')),
    type: z.enum(['B2B', 'B2C']).default('B2C'),
    category: z.enum(['Regular', 'Wholesale', 'VIP', 'Corporate']).default('Regular'),
    gstin: gstinSchema,
    billingAddress: addressSchema,
    shippingAddress: addressSchema,
    city: z.string().trim().max(80).optional(),
    creditLimitPaise: z.coerce.number().int().min(0).default(0),
    openingBalancePaise: z.coerce.number().int().default(0),
    notes: z.string().trim().max(400).optional(),
});
export const updateCustomerSchema = createCustomerSchema
    .omit({ openingBalancePaise: true })
    .partial();
export const importCustomersSchema = z.object({
    rows: z.array(createCustomerSchema).min(1, 'At least one row is required').max(500),
});
export const createSupplierSchema = z.object({
    name: z.string().trim().min(2, 'Supplier name is required').max(140),
    contactPerson: z.string().trim().max(120).optional(),
    phone: z.string().trim().min(7, 'Phone is required').max(20),
    email: z.string().trim().email().optional().or(z.literal('')),
    gstin: gstinSchema,
    address: addressSchema,
    city: z.string().trim().max(80).optional(),
    paymentTermsDays: z.coerce.number().int().min(0).default(30),
    openingBalancePaise: z.coerce.number().int().default(0),
    notes: z.string().trim().max(400).optional(),
});
export const updateSupplierSchema = createSupplierSchema
    .omit({ openingBalancePaise: true })
    .partial();
export const importSuppliersSchema = z.object({
    rows: z.array(createSupplierSchema).min(1, 'At least one row is required').max(500),
});
