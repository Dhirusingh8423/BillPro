import { createCategory, createProduct, createWarehouse, deleteCategory, getInventorySummary, getProductByBarcode, listBatchExpiryReport, listCategories, listProducts, listStockMovements, listWarehouses, recordStockMovement, updateCategory, updateProduct, } from '../services/inventory.service.js';
export async function listCategoriesController(req, res, next) {
    try {
        const categories = await listCategories(req.tenant.businessId, req.query.search);
        res.json({ success: true, data: { categories } });
    }
    catch (err) {
        next(err);
    }
}
export async function createCategoryController(req, res, next) {
    try {
        const category = await createCategory(req.tenant.businessId, req.auth.userId, req.body);
        res.status(201).json({ success: true, data: { category } });
    }
    catch (err) {
        next(err);
    }
}
export async function updateCategoryController(req, res, next) {
    try {
        const category = await updateCategory(req.tenant.businessId, String(req.params.categoryId), req.body);
        res.json({ success: true, data: { category } });
    }
    catch (err) {
        next(err);
    }
}
export async function deleteCategoryController(req, res, next) {
    try {
        const result = await deleteCategory(req.tenant.businessId, String(req.params.categoryId));
        res.json({ success: true, data: result });
    }
    catch (err) {
        next(err);
    }
}
export async function listWarehousesController(req, res, next) {
    try {
        const warehouses = await listWarehouses(req.tenant.businessId, req.tenant.branchIds);
        res.json({ success: true, data: { warehouses } });
    }
    catch (err) {
        next(err);
    }
}
export async function createWarehouseController(req, res, next) {
    try {
        const warehouse = await createWarehouse(req.tenant.businessId, req.auth.userId, req.body);
        res.status(201).json({ success: true, data: { warehouse } });
    }
    catch (err) {
        next(err);
    }
}
export async function listProductsController(req, res, next) {
    try {
        const products = await listProducts(req.tenant.businessId, {
            search: req.query.search,
            category: req.query.category,
            lowStockOnly: req.query.lowStockOnly === 'true',
        });
        res.json({ success: true, data: { products } });
    }
    catch (err) {
        next(err);
    }
}
export async function barcodeLookupController(req, res, next) {
    try {
        const product = await getProductByBarcode(req.tenant.businessId, String(req.params.code));
        res.json({ success: true, data: { product } });
    }
    catch (err) {
        next(err);
    }
}
export async function createProductController(req, res, next) {
    try {
        const product = await createProduct(req.tenant.businessId, req.auth.userId, req.body);
        res.status(201).json({ success: true, data: { product } });
    }
    catch (err) {
        next(err);
    }
}
export async function updateProductController(req, res, next) {
    try {
        const product = await updateProduct(req.tenant.businessId, String(req.params.productId), req.body);
        res.json({ success: true, data: { product } });
    }
    catch (err) {
        next(err);
    }
}
export async function getInventorySummaryController(req, res, next) {
    try {
        const summary = await getInventorySummary(req.tenant.businessId, req.tenant.branchIds);
        res.json({ success: true, data: summary });
    }
    catch (err) {
        next(err);
    }
}
export async function listStockMovementsController(req, res, next) {
    try {
        const movements = await listStockMovements(req.tenant.businessId, req.query.productId);
        res.json({ success: true, data: { movements } });
    }
    catch (err) {
        next(err);
    }
}
export async function recordStockMovementController(req, res, next) {
    try {
        const result = await recordStockMovement(req.tenant.businessId, req.auth.userId, req.body);
        res.status(201).json({ success: true, data: result });
    }
    catch (err) {
        next(err);
    }
}
export async function listBatchExpiryController(req, res, next) {
    try {
        const withinDays = Number(req.query.withinDays ?? 90);
        const batches = await listBatchExpiryReport(req.tenant.businessId, withinDays);
        res.json({ success: true, data: { batches } });
    }
    catch (err) {
        next(err);
    }
}
