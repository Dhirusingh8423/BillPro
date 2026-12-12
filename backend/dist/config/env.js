import dotenv from 'dotenv';
import { z } from 'zod';
dotenv.config();
const envSchema = z.object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(5000),
    MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/billpro'),
    JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
    JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
    JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
    JWT_REFRESH_EXPIRES_DAYS: z.coerce.number().int().positive().default(7),
    CORS_ORIGIN: z.string().default('http://localhost:5173'),
    COOKIE_DOMAIN: z.string().optional().default(''),
    BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(14).default(12),
    BILLING_WEBHOOK_SECRET: z
        .string()
        .min(16)
        .default('billpro_dev_webhook_secret_change_in_prod'),
    BREVO_API_KEY: z.string().optional().default(''),
    BREVO_SENDER_EMAIL: z.string().email().optional().default('noreply@billpro.in'),
    BREVO_SENDER_NAME: z.string().optional().default('BILLPRO'),
}).superRefine((val, ctx) => {
    if (val.NODE_ENV === 'production' &&
        val.BILLING_WEBHOOK_SECRET === 'billpro_dev_webhook_secret_change_in_prod') {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['BILLING_WEBHOOK_SECRET'],
            message: 'BILLING_WEBHOOK_SECRET must be explicitly set in production',
        });
    }
});
let cachedEnv = null;
export function getEnv() {
    if (cachedEnv)
        return cachedEnv;
    const parsed = envSchema.safeParse(process.env);
    if (!parsed.success) {
        const formatted = parsed.error.issues
            .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
            .join('; ');
        throw new Error(`Invalid environment configuration: ${formatted}`);
    }
    cachedEnv = parsed.data;
    return cachedEnv;
}
export function resetEnvCache() {
    cachedEnv = null;
}
