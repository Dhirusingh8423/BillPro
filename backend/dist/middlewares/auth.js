import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { getEnv } from '../config/env.js';
import { Membership } from '../models/Membership.js';
import { User } from '../models/User.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';
export async function requireAuth(req, _res, next) {
    try {
        const header = req.headers.authorization;
        if (!header || !header.startsWith('Bearer ')) {
            throw new UnauthorizedError('Missing or invalid authorization header');
        }
        const token = header.slice('Bearer '.length).trim();
        const env = getEnv();
        const payload = jwt.verify(token, env.JWT_ACCESS_SECRET);
        if (!payload.sub || typeof payload.sub !== 'string') {
            throw new UnauthorizedError('Invalid access token payload');
        }
        const user = await User.findById(payload.sub).select('email isSuperAdmin status').lean();
        if (!user || user.status !== 'active') {
            throw new UnauthorizedError('User account is inactive or no longer exists');
        }
        req.auth = {
            userId: user._id.toString(),
            email: user.email,
            isSuperAdmin: user.isSuperAdmin,
        };
        next();
    }
    catch (err) {
        if (err instanceof jwt.TokenExpiredError) {
            next(new UnauthorizedError('Access token expired', 'TOKEN_EXPIRED'));
            return;
        }
        if (err instanceof jwt.JsonWebTokenError) {
            next(new UnauthorizedError('Invalid access token', 'INVALID_TOKEN'));
            return;
        }
        next(err);
    }
}
/**
 * Protects cookie-authenticated endpoints (refresh, logout) against CSRF.
 * Requires a custom header (X-Requested-With) that cross-site HTML forms/<img> cannot forge
 * and that browsers enforce CORS preflight for.
 */
export function requireCsrfProtection(req, _res, next) {
    const customHeader = req.headers['x-requested-with'];
    if (customHeader !== 'XMLHttpRequest' && customHeader !== 'BillPro-Client') {
        next(new ForbiddenError('Missing required CSRF protection header', 'CSRF_FAILED'));
        return;
    }
    next();
}
/**
 * Verifies that the authenticated user is an active member of the requested business.
 * Never trusts client-supplied tenant IDs without checking MongoDB Membership.
 */
export async function requireTenantMembership(req, _res, next) {
    try {
        if (!req.auth) {
            throw new UnauthorizedError('Authentication required');
        }
        const rawBusinessId = req.params.businessId ||
            req.headers['x-business-id'];
        if (!rawBusinessId || !mongoose.isValidObjectId(rawBusinessId)) {
            throw new ForbiddenError('Valid business context is required', 'INVALID_TENANT');
        }
        const membership = await Membership.findOne({
            userId: req.auth.userId,
            businessId: rawBusinessId,
            status: 'active',
        })
            .populate('roleId')
            .lean();
        if (!membership || !membership.roleId) {
            throw new ForbiddenError('You do not have access to this business', 'TENANT_ACCESS_DENIED');
        }
        req.tenant = {
            businessId: rawBusinessId,
            membershipId: membership._id.toString(),
            roleId: membership.roleId._id.toString(),
            roleSlug: membership.roleId.slug,
            permissions: membership.roleId.permissions,
            allowedModules: membership.roleId.allowedModules ?? ['*'],
            branchIds: membership.branchIds.map((id) => id.toString()),
        };
        next();
    }
    catch (err) {
        next(err);
    }
}
export function requirePermission(permissionKey) {
    return (req, _res, next) => {
        if (!req.tenant) {
            next(new ForbiddenError('Tenant context missing'));
            return;
        }
        if (req.tenant.permissions.includes('*') ||
            req.tenant.permissions.includes(permissionKey)) {
            next();
            return;
        }
        next(new ForbiddenError(`Missing required permission: ${permissionKey}`, 'PERMISSION_DENIED'));
    };
}
/**
 * Enforces branch-level restrictions when a membership is scoped to specific branchIds.
 * If branchIds is empty, the user has business-wide branch access.
 */
export function requireBranchAccess(source = 'params') {
    return (req, _res, next) => {
        if (!req.tenant) {
            next(new ForbiddenError('Tenant context missing'));
            return;
        }
        const allowed = req.tenant.branchIds;
        if (allowed.length === 0) {
            next();
            return;
        }
        const requestedBranchId = source === 'params'
            ? req.params.branchId
            : source === 'query'
                ? req.query.branchId
                : req.body?.branchId;
        if (!requestedBranchId || requestedBranchId === 'all') {
            // If querying 'all' when restricted, controllers can scope by req.tenant.branchIds,
            // or reject explicit unauthorized branch requests.
            if (source === 'params') {
                next(new ForbiddenError('Branch access denied', 'BRANCH_ACCESS_DENIED'));
                return;
            }
            next();
            return;
        }
        if (!allowed.includes(requestedBranchId)) {
            next(new ForbiddenError('You are not authorized to access this branch', 'BRANCH_ACCESS_DENIED'));
            return;
        }
        next();
    };
}
export function requireSuperAdmin(req, _res, next) {
    if (!req.auth || !req.auth.isSuperAdmin) {
        next(new ForbiddenError('Platform Super Admin access required', 'SUPER_ADMIN_REQUIRED'));
        return;
    }
    next();
}
export function requireModuleAccess(moduleKey) {
    return (req, _res, next) => {
        if (!req.tenant) {
            next(new ForbiddenError('Tenant context missing'));
            return;
        }
        const allowed = req.tenant.allowedModules;
        if (allowed.includes('*') || allowed.includes(moduleKey)) {
            next();
            return;
        }
        next(new ForbiddenError(`Access to module '${moduleKey}' is restricted for your role`, 'MODULE_ACCESS_DENIED'));
    };
}
