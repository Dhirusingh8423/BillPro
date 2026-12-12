import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { getEnv } from '../config/env.js';
import { RefreshSession } from '../models/RefreshSession.js';
import { User } from '../models/User.js';
import { generateSecureToken, hashToken } from '../utils/crypto.js';
import { BadRequestError, ConflictError, UnauthorizedError } from '../utils/errors.js';
import { recordAuditLog } from './audit.service.js';
import { createBusinessForUser, listUserBusinesses } from './business.service.js';
import { assertOtpVerificationToken, verifyEmailOtp } from './otp.service.js';
export function issueAccessToken(user) {
    const env = getEnv();
    return jwt.sign({
        email: user.email,
        isSuperAdmin: user.isSuperAdmin,
    }, env.JWT_ACCESS_SECRET, {
        subject: user._id.toString(),
        expiresIn: env.JWT_ACCESS_EXPIRES_IN,
    });
}
async function createRefreshSession(userId, meta) {
    const env = getEnv();
    const rawToken = generateSecureToken(48);
    const tokenHash = hashToken(rawToken);
    const familyId = generateSecureToken(16);
    const expiresAt = new Date(Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000);
    await RefreshSession.create({
        userId,
        familyId,
        tokenHash,
        usedTokenHashes: [],
        expiresAt,
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
    });
    return { rawToken, expiresAt };
}
export async function registerUser(input, meta) {
    const existing = await User.findOne({ email: input.email.toLowerCase() }).lean();
    if (existing) {
        throw new ConflictError('An account with this email already exists');
    }
    const env = getEnv();
    if (input.otpVerificationToken) {
        assertOtpVerificationToken(input.otpVerificationToken, input.email, 'register');
    }
    else if (env.NODE_ENV === 'production' && env.BREVO_API_KEY) {
        throw new BadRequestError('Email OTP verification is required before registration');
    }
    const passwordHash = await bcrypt.hash(input.password, env.BCRYPT_ROUNDS);
    const user = await User.create({
        name: input.name,
        email: input.email.toLowerCase(),
        phone: input.phone,
        passwordHash,
        lastLoginAt: new Date(),
    });
    await createBusinessForUser({
        ownerId: user._id.toString(),
        name: input.businessName,
        businessType: input.businessType,
        gstin: input.gstin,
        isDefault: true,
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
    });
    const accessToken = issueAccessToken(user);
    const refresh = await createRefreshSession(user._id.toString(), meta);
    const memberships = await listUserBusinesses(user._id.toString());
    await recordAuditLog({
        userId: user._id.toString(),
        businessId: memberships[0]?.businessId ?? null,
        action: 'auth.registered',
        resourceType: 'User',
        resourceId: user._id.toString(),
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
    });
    return {
        accessToken,
        refreshToken: refresh.rawToken,
        refreshExpiresAt: refresh.expiresAt,
        user: {
            id: user._id.toString(),
            name: user.name,
            email: user.email,
            phone: user.phone ?? null,
            isSuperAdmin: user.isSuperAdmin,
        },
        memberships,
    };
}
export async function loginUser(email, password, meta) {
    const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');
    if (!user) {
        throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
    }
    if (user.status !== 'active') {
        throw new UnauthorizedError('Account is suspended', 'ACCOUNT_SUSPENDED');
    }
    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
        await recordAuditLog({
            userId: user._id.toString(),
            action: 'auth.login_failed',
            resourceType: 'User',
            resourceId: user._id.toString(),
            ipAddress: meta?.ipAddress,
            userAgent: meta?.userAgent,
        });
        throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
    }
    user.lastLoginAt = new Date();
    await user.save();
    const accessToken = issueAccessToken(user);
    const refresh = await createRefreshSession(user._id.toString(), meta);
    const memberships = await listUserBusinesses(user._id.toString());
    await recordAuditLog({
        userId: user._id.toString(),
        businessId: memberships[0]?.businessId ?? null,
        action: 'auth.logged_in',
        resourceType: 'User',
        resourceId: user._id.toString(),
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
    });
    return {
        accessToken,
        refreshToken: refresh.rawToken,
        refreshExpiresAt: refresh.expiresAt,
        user: {
            id: user._id.toString(),
            name: user.name,
            email: user.email,
            phone: user.phone ?? null,
            isSuperAdmin: user.isSuperAdmin,
        },
        memberships,
    };
}
export async function loginWithEmailOtp(email, code, meta) {
    await verifyEmailOtp({ email, purpose: 'login', code });
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
        throw new UnauthorizedError('No account found for this email', 'INVALID_CREDENTIALS');
    }
    if (user.status !== 'active') {
        throw new UnauthorizedError('Account is suspended', 'ACCOUNT_SUSPENDED');
    }
    user.lastLoginAt = new Date();
    await user.save();
    const accessToken = issueAccessToken(user);
    const refresh = await createRefreshSession(user._id.toString(), meta);
    const memberships = await listUserBusinesses(user._id.toString());
    await recordAuditLog({
        userId: user._id.toString(),
        businessId: memberships[0]?.businessId ?? null,
        action: 'auth.logged_in_otp',
        resourceType: 'User',
        resourceId: user._id.toString(),
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
    });
    return {
        accessToken,
        refreshToken: refresh.rawToken,
        refreshExpiresAt: refresh.expiresAt,
        user: {
            id: user._id.toString(),
            name: user.name,
            email: user.email,
            phone: user.phone ?? null,
            isSuperAdmin: user.isSuperAdmin,
        },
        memberships,
    };
}
export async function rotateRefreshSession(rawRefreshToken, meta) {
    const tokenHash = hashToken(rawRefreshToken);
    // 1. Check if this token was ALREADY used in a previous rotation (replay / theft detection)
    const reusedSession = await RefreshSession.findOne({ usedTokenHashes: tokenHash });
    if (reusedSession) {
        await RefreshSession.updateMany({ familyId: reusedSession.familyId, revokedAt: null }, { $set: { revokedAt: new Date(), revokedReason: 'refresh_token_reuse_detected' } });
        await recordAuditLog({
            userId: reusedSession.userId.toString(),
            action: 'auth.refresh_reuse_detected',
            resourceType: 'RefreshSession',
            resourceId: reusedSession._id.toString(),
            metadata: { familyId: reusedSession.familyId },
            ipAddress: meta?.ipAddress,
            userAgent: meta?.userAgent,
        });
        throw new UnauthorizedError('Refresh token reuse detected. All sessions in this family have been revoked.', 'TOKEN_REUSE_DETECTED');
    }
    // 2. Look up active session by current tokenHash
    const session = await RefreshSession.findOne({ tokenHash });
    if (!session || session.revokedAt) {
        throw new UnauthorizedError('Refresh session is invalid or revoked', 'SESSION_REVOKED');
    }
    if (session.expiresAt.getTime() <= Date.now()) {
        session.revokedAt = new Date();
        session.revokedReason = 'expired';
        await session.save();
        throw new UnauthorizedError('Refresh session has expired', 'SESSION_EXPIRED');
    }
    const user = await User.findById(session.userId);
    if (!user || user.status !== 'active') {
        throw new UnauthorizedError('User account is inactive', 'ACCOUNT_SUSPENDED');
    }
    // 3. Rotate token atomically
    const env = getEnv();
    const nextRawToken = generateSecureToken(48);
    const nextHash = hashToken(nextRawToken);
    const nextExpiresAt = new Date(Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000);
    session.usedTokenHashes.push(tokenHash);
    session.tokenHash = nextHash;
    session.expiresAt = nextExpiresAt;
    session.ipAddress = meta?.ipAddress ?? session.ipAddress;
    session.userAgent = meta?.userAgent ?? session.userAgent;
    await session.save();
    const accessToken = issueAccessToken(user);
    const memberships = await listUserBusinesses(user._id.toString());
    return {
        accessToken,
        refreshToken: nextRawToken,
        refreshExpiresAt: nextExpiresAt,
        user: {
            id: user._id.toString(),
            name: user.name,
            email: user.email,
            phone: user.phone ?? null,
            isSuperAdmin: user.isSuperAdmin,
        },
        memberships,
    };
}
export async function revokeRefreshSession(rawRefreshToken, reason = 'user_logout', meta) {
    if (!rawRefreshToken)
        return;
    const tokenHash = hashToken(rawRefreshToken);
    const session = await RefreshSession.findOneAndUpdate({ tokenHash, revokedAt: null }, { $set: { revokedAt: new Date(), revokedReason: reason } });
    if (session) {
        await recordAuditLog({
            userId: session.userId.toString(),
            action: 'auth.logged_out',
            resourceType: 'RefreshSession',
            resourceId: session._id.toString(),
            ipAddress: meta?.ipAddress,
            userAgent: meta?.userAgent,
        });
    }
}
export async function revokeAllUserSessions(userId, reason = 'logout_all', meta) {
    const result = await RefreshSession.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: new Date(), revokedReason: reason } });
    await recordAuditLog({
        userId,
        action: 'auth.sessions_revoked_all',
        resourceType: 'User',
        resourceId: userId,
        metadata: { count: result.modifiedCount, reason },
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
    });
    return result.modifiedCount;
}
export async function requestPasswordReset(email, meta) {
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
        // Do not reveal whether the email exists
        return { resetTokenPreview: undefined };
    }
    const rawResetToken = generateSecureToken(32);
    user.resetPasswordTokenHash = hashToken(rawResetToken);
    user.resetPasswordExpiresAt = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes
    await user.save();
    await recordAuditLog({
        userId: user._id.toString(),
        action: 'auth.password_reset_requested',
        resourceType: 'User',
        resourceId: user._id.toString(),
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
    });
    const env = getEnv();
    return {
        resetTokenPreview: env.NODE_ENV === 'production' ? undefined : rawResetToken,
    };
}
export async function resetPasswordWithToken(rawToken, newPassword, meta) {
    const tokenHash = hashToken(rawToken);
    const user = await User.findOne({
        resetPasswordTokenHash: tokenHash,
        resetPasswordExpiresAt: { $gt: new Date() },
    }).select('+resetPasswordTokenHash +resetPasswordExpiresAt');
    if (!user) {
        throw new BadRequestError('Password reset token is invalid or has expired');
    }
    const env = getEnv();
    user.passwordHash = await bcrypt.hash(newPassword, env.BCRYPT_ROUNDS);
    user.resetPasswordTokenHash = null;
    user.resetPasswordExpiresAt = null;
    await user.save();
    await revokeAllUserSessions(user._id.toString(), 'password_reset', meta);
    await recordAuditLog({
        userId: user._id.toString(),
        action: 'auth.password_reset_completed',
        resourceType: 'User',
        resourceId: user._id.toString(),
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
    });
}
export async function getCurrentUserContext(userId) {
    const user = await User.findById(userId).lean();
    if (!user) {
        throw new UnauthorizedError('User not found');
    }
    const memberships = await listUserBusinesses(userId);
    return {
        user: {
            id: user._id.toString(),
            name: user.name,
            email: user.email,
            phone: user.phone ?? null,
            isSuperAdmin: user.isSuperAdmin,
        },
        memberships,
    };
}
