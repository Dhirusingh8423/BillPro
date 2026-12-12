import { getEnv } from '../config/env.js';
import { getCurrentUserContext, loginUser, loginWithEmailOtp, registerUser, requestPasswordReset, resetPasswordWithToken, revokeAllUserSessions, revokeRefreshSession, rotateRefreshSession, } from '../services/auth.service.js';
import { sendEmailOtp, verifyEmailOtp } from '../services/otp.service.js';
import { UnauthorizedError } from '../utils/errors.js';
export const REFRESH_COOKIE_NAME = 'billpro_refresh';
function getRefreshCookieOptions(expiresAt) {
    const env = getEnv();
    const isProd = env.NODE_ENV === 'production';
    return {
        httpOnly: true,
        secure: isProd,
        sameSite: isProd ? 'none' : 'lax',
        path: '/api/v1/auth',
        ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
        ...(expiresAt ? { expires: expiresAt } : {}),
    };
}
function getMeta(req) {
    return {
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
    };
}
export async function registerController(req, res, next) {
    try {
        const result = await registerUser(req.body, getMeta(req));
        res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, getRefreshCookieOptions(result.refreshExpiresAt));
        res.status(201).json({
            success: true,
            data: {
                accessToken: result.accessToken,
                user: result.user,
                memberships: result.memberships,
            },
        });
    }
    catch (err) {
        next(err);
    }
}
export async function loginController(req, res, next) {
    try {
        const result = await loginUser(req.body.email, req.body.password, getMeta(req));
        res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, getRefreshCookieOptions(result.refreshExpiresAt));
        res.json({
            success: true,
            data: {
                accessToken: result.accessToken,
                user: result.user,
                memberships: result.memberships,
            },
        });
    }
    catch (err) {
        next(err);
    }
}
export async function sendOtpController(req, res, next) {
    try {
        const result = await sendEmailOtp({
            email: req.body.email,
            purpose: req.body.purpose,
        });
        res.json({ success: true, data: result });
    }
    catch (err) {
        next(err);
    }
}
export async function verifyOtpController(req, res, next) {
    try {
        const result = await verifyEmailOtp({
            email: req.body.email,
            purpose: req.body.purpose,
            code: req.body.code,
        });
        res.json({ success: true, data: result });
    }
    catch (err) {
        next(err);
    }
}
export async function otpLoginController(req, res, next) {
    try {
        const result = await loginWithEmailOtp(req.body.email, req.body.code, getMeta(req));
        res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, getRefreshCookieOptions(result.refreshExpiresAt));
        res.json({
            success: true,
            data: {
                accessToken: result.accessToken,
                user: result.user,
                memberships: result.memberships,
            },
        });
    }
    catch (err) {
        next(err);
    }
}
export async function refreshController(req, res, next) {
    try {
        const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
        if (!rawToken) {
            throw new UnauthorizedError('Missing refresh session cookie', 'MISSING_REFRESH_COOKIE');
        }
        const result = await rotateRefreshSession(rawToken, getMeta(req));
        res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, getRefreshCookieOptions(result.refreshExpiresAt));
        res.json({
            success: true,
            data: {
                accessToken: result.accessToken,
                user: result.user,
                memberships: result.memberships,
            },
        });
    }
    catch (err) {
        res.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions());
        next(err);
    }
}
export async function logoutController(req, res, next) {
    try {
        const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
        await revokeRefreshSession(rawToken, 'user_logout', getMeta(req));
        res.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions());
        res.json({ success: true, data: { message: 'Logged out successfully' } });
    }
    catch (err) {
        next(err);
    }
}
export async function logoutAllController(req, res, next) {
    try {
        const revokedCount = await revokeAllUserSessions(req.auth.userId, 'user_logout_all', getMeta(req));
        res.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions());
        res.json({ success: true, data: { revokedCount } });
    }
    catch (err) {
        next(err);
    }
}
export async function forgotPasswordController(req, res, next) {
    try {
        const result = await requestPasswordReset(req.body.email, getMeta(req));
        res.json({
            success: true,
            data: {
                message: 'If an account matches that email, a password reset link has been sent.',
                ...(result.resetTokenPreview ? { resetTokenPreview: result.resetTokenPreview } : {}),
            },
        });
    }
    catch (err) {
        next(err);
    }
}
export async function resetPasswordController(req, res, next) {
    try {
        await resetPasswordWithToken(req.body.token, req.body.password, getMeta(req));
        res.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions());
        res.json({
            success: true,
            data: { message: 'Password updated successfully. Please sign in again.' },
        });
    }
    catch (err) {
        next(err);
    }
}
export async function meController(req, res, next) {
    try {
        const data = await getCurrentUserContext(req.auth.userId);
        res.json({ success: true, data });
    }
    catch (err) {
        next(err);
    }
}
