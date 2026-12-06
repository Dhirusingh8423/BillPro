import { createBusinessForUser, listUserBusinesses, switchActiveBusiness, } from '../services/business.service.js';
export async function listBusinessesController(req, res, next) {
    try {
        const businesses = await listUserBusinesses(req.auth.userId);
        res.json({ success: true, data: { businesses } });
    }
    catch (err) {
        next(err);
    }
}
export async function createBusinessController(req, res, next) {
    try {
        const created = await createBusinessForUser({
            ownerId: req.auth.userId,
            name: req.body.name,
            businessType: req.body.businessType,
            gstin: req.body.gstin,
            city: req.body.city,
            phone: req.body.phone,
            ipAddress: req.ip,
            userAgent: req.headers['user-agent'],
        });
        const businesses = await listUserBusinesses(req.auth.userId);
        res.status(201).json({ success: true, data: { created, businesses } });
    }
    catch (err) {
        next(err);
    }
}
export async function switchBusinessController(req, res, next) {
    try {
        const businessId = String(req.params.businessId);
        const active = await switchActiveBusiness(req.auth.userId, businessId, {
            ipAddress: req.ip,
            userAgent: req.headers['user-agent'],
        });
        res.json({ success: true, data: { activeBusiness: active } });
    }
    catch (err) {
        next(err);
    }
}
export async function getBusinessContextController(req, res) {
    res.json({
        success: true,
        data: {
            tenant: req.tenant,
        },
    });
}
