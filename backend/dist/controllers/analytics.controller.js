import { drillDownAnalytics, getComprehensiveAnalytics, } from '../services/analytics.service.js';
export async function comprehensiveAnalyticsController(req, res, next) {
    try {
        const data = await getComprehensiveAnalytics({
            businessId: req.tenant.businessId,
            branchId: req.query.branchId,
            startDate: req.query.startDate,
            endDate: req.query.endDate,
        });
        res.json({ success: true, data });
    }
    catch (err) {
        next(err);
    }
}
export async function drillDownAnalyticsController(req, res, next) {
    try {
        const transactions = await drillDownAnalytics({
            businessId: req.tenant.businessId,
            dimension: req.query.dimension ?? 'customer',
            key: String(req.query.key ?? ''),
        });
        res.json({ success: true, data: { transactions } });
    }
    catch (err) {
        next(err);
    }
}
