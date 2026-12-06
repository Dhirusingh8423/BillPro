import { checkoutKot, createKot, createServiceRecord, createTable, listKots, listServiceRecords, listTables, listWholesalePriceRules, updateKotStatus, updateServiceRecordStatus, updateTableReservation, upsertWholesalePriceRule, } from '../services/industry.service.js';
export async function listTablesController(req, res, next) {
    try {
        const tables = await listTables(req.tenant.businessId);
        res.json({ success: true, data: { tables } });
    }
    catch (err) {
        next(err);
    }
}
export async function createTableController(req, res, next) {
    try {
        const table = await createTable(req.tenant.businessId, req.body);
        res.status(201).json({ success: true, data: { table } });
    }
    catch (err) {
        next(err);
    }
}
export async function updateTableController(req, res, next) {
    try {
        const table = await updateTableReservation(req.tenant.businessId, String(req.params.tableId), req.body);
        res.json({ success: true, data: { table } });
    }
    catch (err) {
        next(err);
    }
}
export async function listKotsController(req, res, next) {
    try {
        const kots = await listKots(req.tenant.businessId);
        res.json({ success: true, data: { kots } });
    }
    catch (err) {
        next(err);
    }
}
export async function createKotController(req, res, next) {
    try {
        const kot = await createKot(req.tenant.businessId, req.auth.userId, req.body);
        res.status(201).json({ success: true, data: { kot } });
    }
    catch (err) {
        next(err);
    }
}
export async function updateKotStatusController(req, res, next) {
    try {
        const kot = await updateKotStatus(req.tenant.businessId, String(req.params.kotId), req.body.status);
        res.json({ success: true, data: { kot } });
    }
    catch (err) {
        next(err);
    }
}
export async function checkoutKotController(req, res, next) {
    try {
        const result = await checkoutKot({
            businessId: req.tenant.businessId,
            kotId: String(req.params.kotId),
            userId: req.auth.userId,
            userPermissions: req.tenant.permissions,
            allowedBranchIds: req.tenant.branchIds,
            paymentMode: req.body.paymentMode ?? 'UPI',
        });
        res.status(201).json({ success: true, data: result });
    }
    catch (err) {
        next(err);
    }
}
export async function listServiceRecordsController(req, res, next) {
    try {
        const records = await listServiceRecords(req.tenant.businessId);
        res.json({ success: true, data: { records } });
    }
    catch (err) {
        next(err);
    }
}
export async function createServiceRecordController(req, res, next) {
    try {
        const record = await createServiceRecord(req.tenant.businessId, req.auth.userId, req.body);
        res.status(201).json({ success: true, data: { record } });
    }
    catch (err) {
        next(err);
    }
}
export async function updateServiceRecordController(req, res, next) {
    try {
        const record = await updateServiceRecordStatus(req.tenant.businessId, String(req.params.recordId), req.body.status);
        res.json({ success: true, data: { record } });
    }
    catch (err) {
        next(err);
    }
}
export async function listWholesalePricingController(req, res, next) {
    try {
        const rules = await listWholesalePriceRules(req.tenant.businessId);
        res.json({ success: true, data: { rules } });
    }
    catch (err) {
        next(err);
    }
}
export async function upsertWholesalePricingController(req, res, next) {
    try {
        const rule = await upsertWholesalePriceRule(req.tenant.businessId, req.body);
        res.status(201).json({ success: true, data: { rule } });
    }
    catch (err) {
        next(err);
    }
}
