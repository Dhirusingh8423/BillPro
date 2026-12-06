import type { NextFunction, Request, Response } from 'express';
import {
  createCategory,
  createProduct,
  createWarehouse,
  deleteCategory,
  getInventorySummary,
  getProductByBarcode,
  listBatchExpiryReport,
  listCategories,
  listProducts,
  listStockMovements,
  listWarehouses,
  recordStockMovement,
  updateCategory,
  updateProduct,
} from '../services/inventory.service.js';

export async function listCategoriesController(req: Request, res: Response, next: NextFunction) {
  try {
    const categories = await listCategories(
      req.tenant!.businessId,
      req.query.search as string | undefined,
    );
    res.json({ success: true, data: { categories } });
  } catch (err) {
    next(err);
  }
}

export async function createCategoryController(req: Request, res: Response, next: NextFunction) {
  try {
    const category = await createCategory(req.tenant!.businessId, req.auth!.userId, req.body);
    res.status(201).json({ success: true, data: { category } });
  } catch (err) {
    next(err);
  }
}

export async function updateCategoryController(req: Request, res: Response, next: NextFunction) {
  try {
    const category = await updateCategory(
      req.tenant!.businessId,
      String(req.params.categoryId),
      req.body,
    );
    res.json({ success: true, data: { category } });
  } catch (err) {
    next(err);
  }
}

export async function deleteCategoryController(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await deleteCategory(req.tenant!.businessId, String(req.params.categoryId));
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function listWarehousesController(req: Request, res: Response, next: NextFunction) {
  try {
    const warehouses = await listWarehouses(req.tenant!.businessId, req.tenant!.branchIds);
    res.json({ success: true, data: { warehouses } });
  } catch (err) {
    next(err);
  }
}

export async function createWarehouseController(req: Request, res: Response, next: NextFunction) {
  try {
    const warehouse = await createWarehouse(req.tenant!.businessId, req.auth!.userId, req.body);
    res.status(201).json({ success: true, data: { warehouse } });
  } catch (err) {
    next(err);
  }
}

export async function listProductsController(req: Request, res: Response, next: NextFunction) {
  try {
    const products = await listProducts(req.tenant!.businessId, {
      search: req.query.search as string | undefined,
      category: req.query.category as string | undefined,
      lowStockOnly: req.query.lowStockOnly === 'true',
    });
    res.json({ success: true, data: { products } });
  } catch (err) {
    next(err);
  }
}

export async function barcodeLookupController(req: Request, res: Response, next: NextFunction) {
  try {
    const product = await getProductByBarcode(req.tenant!.businessId, String(req.params.code));
    res.json({ success: true, data: { product } });
  } catch (err) {
    next(err);
  }
}

export async function createProductController(req: Request, res: Response, next: NextFunction) {
  try {
    const product = await createProduct(req.tenant!.businessId, req.auth!.userId, req.body);
    res.status(201).json({ success: true, data: { product } });
  } catch (err) {
    next(err);
  }
}

export async function updateProductController(req: Request, res: Response, next: NextFunction) {
  try {
    const product = await updateProduct(
      req.tenant!.businessId,
      String(req.params.productId),
      req.body,
    );
    res.json({ success: true, data: { product } });
  } catch (err) {
    next(err);
  }
}

export async function getInventorySummaryController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const summary = await getInventorySummary(req.tenant!.businessId, req.tenant!.branchIds);
    res.json({ success: true, data: summary });
  } catch (err) {
    next(err);
  }
}

export async function listStockMovementsController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const movements = await listStockMovements(
      req.tenant!.businessId,
      req.query.productId as string | undefined,
    );
    res.json({ success: true, data: { movements } });
  } catch (err) {
    next(err);
  }
}

export async function recordStockMovementController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const result = await recordStockMovement(req.tenant!.businessId, req.auth!.userId, req.body);
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function listBatchExpiryController(req: Request, res: Response, next: NextFunction) {
  try {
    const withinDays = Number(req.query.withinDays ?? 90);
    const batches = await listBatchExpiryReport(req.tenant!.businessId, withinDays);
    res.json({ success: true, data: { batches } });
  } catch (err) {
    next(err);
  }
}
