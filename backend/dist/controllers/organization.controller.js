import { createBranch, createRole, FULL_PERMISSIONS_CATALOG, getBusinessProfile, getEmployeeActivity, inviteOrCreateEmployee, listBranchesDetailed, listEmployees, listRoles, updateBranch, updateBusinessLogo, updateBusinessProfile, updateEmployee, updateRole, } from '../services/organization.service.js';
function getMeta(req) {
    return { ipAddress: req.ip, userAgent: req.headers['user-agent'] };
}
export async function getBusinessProfileController(req, res, next) {
    try {
        const profile = await getBusinessProfile(req.tenant.businessId);
        res.json({ success: true, data: { profile } });
    }
    catch (err) {
        next(err);
    }
}
export async function updateBusinessProfileController(req, res, next) {
    try {
        const profile = await updateBusinessProfile(req.tenant.businessId, req.auth.userId, req.body, getMeta(req));
        res.json({ success: true, data: { profile } });
    }
    catch (err) {
        next(err);
    }
}
export async function uploadBusinessLogoController(req, res, next) {
    try {
        const result = await updateBusinessLogo(req.tenant.businessId, req.auth.userId, req.body.dataUrl, getMeta(req));
        res.json({ success: true, data: result });
    }
    catch (err) {
        next(err);
    }
}
export async function listBranchesDetailedController(req, res, next) {
    try {
        const branches = await listBranchesDetailed(req.tenant.businessId, req.tenant.branchIds);
        res.json({ success: true, data: { branches } });
    }
    catch (err) {
        next(err);
    }
}
export async function createBranchController(req, res, next) {
    try {
        const branch = await createBranch(req.tenant.businessId, req.auth.userId, req.body, getMeta(req));
        res.status(201).json({ success: true, data: { branch: { id: branch._id.toString(), name: branch.name, code: branch.code } } });
    }
    catch (err) {
        next(err);
    }
}
export async function updateBranchController(req, res, next) {
    try {
        const branch = await updateBranch(req.tenant.businessId, String(req.params.branchId), req.auth.userId, req.body, getMeta(req));
        res.json({ success: true, data: { branch: { id: branch._id.toString(), name: branch.name, isActive: branch.isActive } } });
    }
    catch (err) {
        next(err);
    }
}
export async function listPermissionsController(_req, res) {
    res.json({ success: true, data: { permissions: FULL_PERMISSIONS_CATALOG } });
}
export async function listRolesController(req, res, next) {
    try {
        const roles = await listRoles(req.tenant.businessId);
        res.json({ success: true, data: { roles } });
    }
    catch (err) {
        next(err);
    }
}
export async function createRoleController(req, res, next) {
    try {
        const role = await createRole(req.tenant.businessId, req.auth.userId, req.body, getMeta(req));
        res.status(201).json({ success: true, data: { role: { id: role._id.toString(), name: role.name, slug: role.slug } } });
    }
    catch (err) {
        next(err);
    }
}
export async function updateRoleController(req, res, next) {
    try {
        const role = await updateRole(req.tenant.businessId, String(req.params.roleId), req.auth.userId, req.body, getMeta(req));
        res.json({ success: true, data: { role: { id: role._id.toString(), name: role.name } } });
    }
    catch (err) {
        next(err);
    }
}
export async function listEmployeesController(req, res, next) {
    try {
        const employees = await listEmployees(req.tenant.businessId);
        res.json({ success: true, data: { employees } });
    }
    catch (err) {
        next(err);
    }
}
export async function createEmployeeController(req, res, next) {
    try {
        const result = await inviteOrCreateEmployee(req.tenant.businessId, req.auth.userId, req.body, getMeta(req));
        res.status(201).json({ success: true, data: result });
    }
    catch (err) {
        next(err);
    }
}
export async function updateEmployeeController(req, res, next) {
    try {
        const result = await updateEmployee(req.tenant.businessId, String(req.params.membershipId), req.auth.userId, req.body, getMeta(req));
        res.json({ success: true, data: result });
    }
    catch (err) {
        next(err);
    }
}
export async function getEmployeeActivityController(req, res, next) {
    try {
        const activity = await getEmployeeActivity(req.tenant.businessId, String(req.params.membershipId));
        res.json({ success: true, data: { activity } });
    }
    catch (err) {
        next(err);
    }
}
