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
export const registerSchema = z.object({
    name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
    email: z.string().trim().email('Valid email address is required').toLowerCase(),
    phone: z.string().trim().min(10, 'Phone must be at least 10 digits').max(20).optional(),
    password: z
        .string()
        .min(8, 'Password must be at least 8 characters')
        .max(128)
        .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
        .regex(/[0-9]/, 'Password must contain at least one number'),
    businessName: z.string().trim().min(2, 'Business name is required').max(140),
    businessType: z.enum(businessCategories).default('retail'),
    gstin: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Invalid Indian GSTIN format')
        .optional()
        .or(z.literal('')),
    otpVerificationToken: z.string().trim().min(10).optional(),
});
export const loginSchema = z.object({
    email: z.string().trim().email('Valid email is required').toLowerCase(),
    password: z.string().min(1, 'Password is required'),
});
export const forgotPasswordSchema = z.object({
    email: z.string().trim().email('Valid email is required').toLowerCase(),
});
export const resetPasswordSchema = z.object({
    token: z.string().trim().min(20, 'Valid reset token is required'),
    password: z
        .string()
        .min(8, 'Password must be at least 8 characters')
        .max(128)
        .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
        .regex(/[0-9]/, 'Password must contain at least one number'),
});
export const sendOtpSchema = z.object({
    email: z.string().trim().email('Valid email is required').toLowerCase(),
    purpose: z.enum(['register', 'login', 'reset_password']).default('login'),
});
export const verifyOtpSchema = z.object({
    email: z.string().trim().email('Valid email is required').toLowerCase(),
    purpose: z.enum(['register', 'login', 'reset_password']).default('login'),
    code: z.string().trim().regex(/^[0-9]{6}$/, 'Enter a valid 6-digit OTP'),
});
export const otpLoginSchema = z.object({
    email: z.string().trim().email('Valid email is required').toLowerCase(),
    code: z.string().trim().regex(/^[0-9]{6}$/, 'Enter a valid 6-digit OTP'),
});
export const createBusinessSchema = z.object({
    name: z.string().trim().min(2, 'Business name is required').max(140),
    businessType: z.enum(businessCategories).default('retail'),
    gstin: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Invalid Indian GSTIN format')
        .optional()
        .or(z.literal('')),
    city: z.string().trim().max(80).optional(),
    phone: z.string().trim().max(20).optional(),
});
