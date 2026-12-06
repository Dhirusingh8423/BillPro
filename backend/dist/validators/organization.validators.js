import { z } from 'zod';
const businessCategories = [
    'retail',
    'grocery',
    'clothing',
    'electronics',
    'pharmacy',
    'wholesale',
    'distributor',
    'restaurant',
    'cafe',
    'service',
    'agency',
];
export const updateBusinessProfileSchema = z.object({
    name: z.string().trim().min(2).max(140).optional(),
    legalName: z.string().trim().max(160).optional(),
    businessType: z.enum(businessCategories).optional(),
    gstRegistered: z.boolean().optional(),
    gstin: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Invalid Indian GSTIN')
        .optional()
        .or(z.literal('')),
    compositionScheme: z.boolean().optional(),
    phone: z.string().trim().max(20).optional(),
    email: z.string().trim().email().optional().or(z.literal('')),
    website: z.string().trim().max(160).optional(),
    address: z
        .object({
        line1: z.string().trim().max(200).optional(),
        line2: z.string().trim().max(200).optional(),
        city: z.string().trim().max(80).optional(),
        state: z.string().trim().max(80).optional(),
        pincode: z.string().trim().max(12).optional(),
        country: z.string().trim().max(60).optional(),
    })
        .optional(),
    invoiceSettings: z
        .object({
        prefix: z.string().trim().toUpperCase().min(1).max(12).optional(),
        nextNumber: z.coerce.number().int().min(1).optional(),
        termsAndConditions: z.string().trim().max(500).optional(),
        showLogo: z.boolean().optional(),
    })
        .optional(),
    financialYearStartMonth: z.coerce.number().int().min(1).max(12).optional(),
    currencyCode: z.string().trim().toUpperCase().min(3).max(6).optional(),
    currencySymbol: z.string().trim().min(1).max(4).optional(),
    modules: z
        .object({
        pos: z.boolean().optional(),
        inventory: z.boolean().optional(),
        gstReports: z.boolean().optional(),
        restaurantPos: z.boolean().optional(),
        purchases: z.boolean().optional(),
        accounting: z.boolean().optional(),
        hr: z.boolean().optional(),
    })
        .optional(),
});
export const uploadLogoSchema = z.object({
    dataUrl: z
        .string()
        .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/, 'Logo must be a valid PNG, JPEG, or WebP base64 image')
        .max(2_800_000, 'Logo image must be under 2 MB'),
});
export const createBranchSchema = z.object({
    name: z.string().trim().min(2, 'Branch name is required').max(100),
    code: z
        .string()
        .trim()
        .toUpperCase()
        .min(2, 'Branch code must be at least 2 characters')
        .max(20),
    phone: z.string().trim().max(20).optional(),
    email: z.string().trim().email().optional().or(z.literal('')),
    address: z
        .object({
        line1: z.string().trim().max(200).optional(),
        city: z.string().trim().max(80).optional(),
        state: z.string().trim().max(80).optional(),
        pincode: z.string().trim().max(12).optional(),
    })
        .optional(),
    managerId: z.string().optional().nullable(),
    settings: z
        .object({
        invoicePrefixOverride: z.string().trim().toUpperCase().max(12).optional(),
        enablePos: z.boolean().optional(),
        receiptFooter: z.string().trim().max(240).optional(),
    })
        .optional(),
});
export const updateBranchSchema = createBranchSchema.partial().extend({
    isActive: z.boolean().optional(),
});
export const createRoleSchema = z.object({
    name: z.string().trim().min(2).max(80),
    description: z.string().trim().max(200).optional(),
    permissions: z.array(z.string().min(1)).min(1, 'Select at least one permission'),
    allowedModules: z.array(z.string().min(1)).default(['*']),
});
export const updateRoleSchema = createRoleSchema.partial();
export const createEmployeeSchema = z.object({
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().toLowerCase(),
    phone: z.string().trim().max(20).optional(),
    password: z
        .string()
        .min(8, 'Temporary password must be at least 8 characters')
        .regex(/[A-Z]/, 'Password must include an uppercase letter')
        .regex(/[0-9]/, 'Password must include a number'),
    roleId: z.string().min(1, 'Role is required'),
    branchIds: z.array(z.string()).default([]),
});
export const updateEmployeeSchema = z.object({
    name: z.string().trim().min(2).max(120).optional(),
    phone: z.string().trim().max(20).optional(),
    roleId: z.string().optional(),
    branchIds: z.array(z.string()).optional(),
    status: z.enum(['active', 'invited', 'revoked']).optional(),
});
