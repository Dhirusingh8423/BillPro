import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { getEnv } from '../config/env.js';
import { forgotPasswordController, loginController, logoutAllController, logoutController, meController, otpLoginController, refreshController, registerController, resetPasswordController, sendOtpController, verifyOtpController, } from '../controllers/auth.controller.js';
import { requireAuth, requireCsrfProtection } from '../middlewares/auth.js';
import { validateBody } from '../middlewares/validate.js';
import { forgotPasswordSchema, loginSchema, otpLoginSchema, registerSchema, resetPasswordSchema, sendOtpSchema, verifyOtpSchema, } from '../validators/auth.validators.js';
export function createAuthRouter() {
    const router = Router();
    const env = getEnv();
    const authRateLimiter = rateLimit({
        windowMs: 15 * 60 * 1000,
        max: env.NODE_ENV === 'test' ? 1000 : 30,
        standardHeaders: true,
        legacyHeaders: false,
        message: {
            success: false,
            error: {
                code: 'RATE_LIMITED',
                message: 'Too many authentication attempts. Please try again later.',
            },
        },
    });
    const otpRateLimiter = rateLimit({
        windowMs: 15 * 60 * 1000,
        max: env.NODE_ENV === 'test' ? 200 : 12,
        standardHeaders: true,
        legacyHeaders: false,
        message: {
            success: false,
            error: {
                code: 'RATE_LIMITED',
                message: 'Too many OTP requests from this IP. Please try again later.',
            },
        },
    });
    router.post('/otp/send', otpRateLimiter, validateBody(sendOtpSchema), sendOtpController);
    router.post('/otp/verify', otpRateLimiter, validateBody(verifyOtpSchema), verifyOtpController);
    router.post('/otp/login', otpRateLimiter, validateBody(otpLoginSchema), otpLoginController);
    router.post('/register', authRateLimiter, validateBody(registerSchema), registerController);
    router.post('/login', authRateLimiter, validateBody(loginSchema), loginController);
    router.post('/refresh', requireCsrfProtection, refreshController);
    router.post('/logout', requireCsrfProtection, logoutController);
    router.post('/logout-all', requireAuth, logoutAllController);
    router.post('/forgot-password', authRateLimiter, validateBody(forgotPasswordSchema), forgotPasswordController);
    router.post('/reset-password', authRateLimiter, validateBody(resetPasswordSchema), resetPasswordController);
    router.get('/me', requireAuth, meController);
    return router;
}
