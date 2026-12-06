import { Router } from 'express';
import { requireAuth, requireSuperAdmin } from '../middlewares/auth.js';
import { getGlobalAdminOverview, getPlatformSettings, listAllBusinessesAdmin, listSystemAuditLogs, setBusinessSuspensionStatus, updatePlanAdmin, updatePlatformSettings, } from '../services/superadmin.service.js';
export function createAdminRouter() {
    const router = Router();
    router.use(requireAuth, requireSuperAdmin);
    router.get('/overview', async (_req, res, next) => {
        try {
            const data = await getGlobalAdminOverview();
            res.json({ success: true, data });
        }
        catch (err) {
            next(err);
        }
    });
    router.get('/businesses', async (_req, res, next) => {
        try {
            const businesses = await listAllBusinessesAdmin();
            res.json({ success: true, data: { businesses } });
        }
        catch (err) {
            next(err);
        }
    });
    router.patch('/businesses/:businessId/status', async (req, res, next) => {
        try {
            const result = await setBusinessSuspensionStatus(String(req.params.businessId), req.auth.userId, Boolean(req.body.isActive), req.body.reason);
            res.json({ success: true, data: result });
        }
        catch (err) {
            next(err);
        }
    });
    router.put('/plans/:slug', async (req, res, next) => {
        try {
            const plan = await updatePlanAdmin(String(req.params.slug), req.body);
            res.json({ success: true, data: { plan } });
        }
        catch (err) {
            next(err);
        }
    });
    router.get('/settings', async (_req, res, next) => {
        try {
            const settings = await getPlatformSettings();
            res.json({ success: true, data: { settings } });
        }
        catch (err) {
            next(err);
        }
    });
    router.put('/settings', async (req, res, next) => {
        try {
            const settings = await updatePlatformSettings(req.auth.userId, req.body);
            res.json({ success: true, data: { settings } });
        }
        catch (err) {
            next(err);
        }
    });
    router.get('/audit-logs', async (_req, res, next) => {
        try {
            const logs = await listSystemAuditLogs();
            res.json({ success: true, data: { logs } });
        }
        catch (err) {
            next(err);
        }
    });
    return router;
}
