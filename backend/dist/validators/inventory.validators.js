import { z } from 'zod';
export const createCategorySchema = z.object({
    name: z.string().trim().min(2, 'Category name is required').max(80),
    description: z.string().trim().max(200).optional(),
});
export const updateCategorySchema = createCategorySchema.partial();
export const createWarehouseSchema = z.object({
    branchId: z.string().min(1, 'Branch is required'),
    name: z.string().trim().min(2, 'Warehouse name is required').max(100),
    code: z.string().trim().toUpperCase().min(2).max(20),
    city: z.string().trim().max(80).optional(),
});
export const createProductSchema = z.object({
    name: z.string().trim().min(2, 'Product name is required').max(160),
    sku: z.string().trim().toUpperCase().min(2, 'SKU is required').max(40),
    barcode: z.string().trim().max(60).optional(),
    category: z.string().trim().min(1, 'Category is required').max(80),
    brand: z.string().trim().max(80).optional(),
    description: z.string().trim().max(500).optional(),
    unit: z.string().trim().min(1).max(20).default('pcs'),
    purchasePricePaise: z.coerce.number().int().min(0).default(0),
    sellingPricePaise: z.coerce.number().int().min(0),
    mrpPaise: z.coerce.number().int().min(0).default(0),
    hsn: z.string().trim().min(2, 'HSN/SAC is required').max(12),
    gstCategory: z.enum(['taxable', 'exempt', 'nil_rated', 'non_gst']).default('taxable'),
    gstRate: z.coerce.number().refine((v) => [0, 5, 12, 18, 28].includes(v), 'Invalid GST slab').default(18),
    taxInclusive: z.boolean().default(false),
    images: z.array(z.string()).max(5).default([]),
    variants: z
        .array(z.object({
        sku: z.string().trim().toUpperCase().min(1),
        name: z.string().trim().min(1),
        pricePaise: z.coerce.number().int().min(0),
        stock: z.coerce.number().int().min(0).default(0),
    }))
        .default([]),
    trackSerialNumbers: z.boolean().default(false),
    trackBatches: z.boolean().default(false),
    allowNegativeStock: z.boolean().default(false),
    openingStock: z.coerce.number().int().min(0).default(0),
    warehouseId: z.string().optional(),
    lowStockThreshold: z.coerce.number().int().min(0).default(10),
});
export const updateProductSchema = createProductSchema
    .omit({ openingStock: true, warehouseId: true })
    .partial();
export const stockMovementSchema = z.object({
    productId: z.string().min(1, 'Product is required'),
    warehouseId: z.string().min(1, 'Warehouse is required'),
    toWarehouseId: z.string().optional(),
    type: z.enum(['opening', 'stock_in', 'stock_out', 'transfer', 'adjustment']),
    quantity: z.coerce.number().int().refine((v) => v !== 0, 'Quantity cannot be zero'),
    unitCostPaise: z.coerce.number().int().min(0).optional(),
    batchNumber: z.string().trim().toUpperCase().max(40).optional(),
    expiryDate: z.string().optional(),
    serialNumbers: z.array(z.string().trim()).default([]),
    reference: z.string().trim().max(120).optional(),
    note: z.string().trim().max(300).optional(),
});
