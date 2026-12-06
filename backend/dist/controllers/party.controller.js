import { createCustomer, createSupplier, getCustomerStatement, getSupplierStatement, importCustomersBulk, importSuppliersBulk, listCustomers, listSuppliers, updateCustomer, updateSupplier, } from '../services/party.service.js';
export async function listCustomersController(req, res, next) {
    try {
        const customers = await listCustomers(req.tenant.businessId, {
            search: req.query.search,
            type: req.query.type,
            category: req.query.category,
            hasOutstanding: req.query.hasOutstanding === 'true',
        });
        res.json({ success: true, data: { customers } });
    }
    catch (err) {
        next(err);
    }
}
export async function createCustomerController(req, res, next) {
    try {
        const customer = await createCustomer(req.tenant.businessId, req.auth.userId, req.body);
        res.status(201).json({ success: true, data: { customer } });
    }
    catch (err) {
        next(err);
    }
}
export async function updateCustomerController(req, res, next) {
    try {
        const customer = await updateCustomer(req.tenant.businessId, String(req.params.customerId), req.body);
        res.json({ success: true, data: { customer } });
    }
    catch (err) {
        next(err);
    }
}
export async function importCustomersController(req, res, next) {
    try {
        const result = await importCustomersBulk(req.tenant.businessId, req.auth.userId, req.body.rows);
        res.status(201).json({ success: true, data: result });
    }
    catch (err) {
        next(err);
    }
}
export async function getCustomerStatementController(req, res, next) {
    try {
        const statement = await getCustomerStatement(req.tenant.businessId, String(req.params.customerId));
        res.json({ success: true, data: statement });
    }
    catch (err) {
        next(err);
    }
}
export async function listSuppliersController(req, res, next) {
    try {
        const suppliers = await listSuppliers(req.tenant.businessId, {
            search: req.query.search,
            hasPayable: req.query.hasPayable === 'true',
        });
        res.json({ success: true, data: { suppliers } });
    }
    catch (err) {
        next(err);
    }
}
export async function createSupplierController(req, res, next) {
    try {
        const supplier = await createSupplier(req.tenant.businessId, req.auth.userId, req.body);
        res.status(201).json({ success: true, data: { supplier } });
    }
    catch (err) {
        next(err);
    }
}
export async function updateSupplierController(req, res, next) {
    try {
        const supplier = await updateSupplier(req.tenant.businessId, String(req.params.supplierId), req.body);
        res.json({ success: true, data: { supplier } });
    }
    catch (err) {
        next(err);
    }
}
export async function importSuppliersController(req, res, next) {
    try {
        const result = await importSuppliersBulk(req.tenant.businessId, req.auth.userId, req.body.rows);
        res.status(201).json({ success: true, data: result });
    }
    catch (err) {
        next(err);
    }
}
export async function getSupplierStatementController(req, res, next) {
    try {
        const statement = await getSupplierStatement(req.tenant.businessId, String(req.params.supplierId));
        res.json({ success: true, data: statement });
    }
    catch (err) {
        next(err);
    }
}
