import mongoose from 'mongoose';
import { Branch } from '../models/Branch.js';
import { Category } from '../models/Category.js';
import { Product } from '../models/Product.js';
import { StockBalance } from '../models/StockBalance.js';
import { StockBatch } from '../models/StockBatch.js';
import { StockMovement, type StockMovementType } from '../models/StockMovement.js';
import { Warehouse } from '../models/Warehouse.js';
import { AppError, BadRequestError, ConflictError, NotFoundError } from '../utils/errors.js';
import { recordAuditLog } from './audit.service.js';
import { enforcePlanLimit } from './subscription.service.js';

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export async function ensureDefaultWarehouse(businessId: string) {
  let wh = await Warehouse.findOne({ businessId, isDefault: true });
  if (wh) return wh;

  let branch = await Branch.findOne({ businessId, isHeadquarters: true });
  if (!branch) {
    branch = await Branch.create({
      businessId,
      name: 'Main Branch',
      code: 'HQ',
      isHeadquarters: true,
    });
  }

  wh = await Warehouse.create({
    businessId,
    branchId: branch._id,
    name: 'Main Warehouse',
    code: 'WH-HQ',
    isDefault: true,
  });
  return wh;
}

// ─── CATEGORIES ───────────────────────────────────────────────────────────────

export async function listCategories(businessId: string, search?: string) {
  const query: Record<string, unknown> = { businessId, isActive: true };
  if (search?.trim()) {
    query.name = { $regex: search.trim(), $options: 'i' };
  }
  const categories = await Category.find(query).sort({ name: 1 }).lean();
  const productCounts = await Product.aggregate([
    { $match: { businessId: new mongoose.Types.ObjectId(businessId), isActive: true } },
    { $group: { _id: '$category', count: { $sum: 1 } } },
  ]);
  const countMap = new Map<string, number>(
    productCounts.map((c) => [String(c._id), Number(c.count)]),
  );

  return categories.map((c) => ({
    id: c._id.toString(),
    name: c.name,
    slug: c.slug,
    description: c.description ?? '',
    productCount: countMap.get(c.name) ?? 0,
  }));
}

export async function createCategory(
  businessId: string,
  userId: string,
  input: { name: string; description?: string },
) {
  const slug = slugify(input.name);
  const existing = await Category.findOne({ businessId, slug }).lean();
  if (existing) throw new ConflictError('Category already exists');

  const category = await Category.create({
    businessId,
    name: input.name,
    slug,
    description: input.description,
  });

  await recordAuditLog({
    userId,
    businessId,
    action: 'category.created',
    resourceType: 'Category',
    resourceId: category._id.toString(),
    metadata: { name: category.name },
  });

  return { id: category._id.toString(), name: category.name, slug: category.slug };
}

export async function updateCategory(
  businessId: string,
  categoryId: string,
  patch: { name?: string; description?: string },
) {
  const category = await Category.findOne({ _id: categoryId, businessId });
  if (!category) throw new NotFoundError('Category not found');

  const oldName = category.name;
  if (patch.name) {
    category.name = patch.name;
    category.slug = slugify(patch.name);
  }
  if (patch.description !== undefined) category.description = patch.description;
  await category.save();

  if (patch.name && patch.name !== oldName) {
    await Product.updateMany(
      { businessId, categoryId: category._id },
      { $set: { category: patch.name } },
    );
  }
  return { id: category._id.toString(), name: category.name, slug: category.slug };
}

export async function deleteCategory(businessId: string, categoryId: string) {
  const category = await Category.findOne({ _id: categoryId, businessId });
  if (!category) throw new NotFoundError('Category not found');

  const inUseCount = await Product.countDocuments({
    businessId,
    isActive: true,
    $or: [{ categoryId: category._id }, { category: category.name }],
  });
  if (inUseCount > 0) {
    throw new ConflictError(
      `Cannot delete category '${category.name}' because ${inUseCount} active product(s) use it`,
    );
  }

  await Category.deleteOne({ _id: category._id });
  return { deleted: true };
}

// ─── WAREHOUSES ───────────────────────────────────────────────────────────────

export async function listWarehouses(businessId: string, allowedBranchIds: string[]) {
  await ensureDefaultWarehouse(businessId);
  const query: Record<string, unknown> = { businessId, isActive: true };
  if (allowedBranchIds.length > 0) {
    query.branchId = { $in: allowedBranchIds };
  }
  const warehouses = await Warehouse.find(query)
    .populate<{ branchId: { _id: mongoose.Types.ObjectId; name: string; code: string } }>(
      'branchId',
      'name code',
    )
    .sort({ isDefault: -1, name: 1 })
    .lean();

  return warehouses.map((w) => ({
    id: w._id.toString(),
    name: w.name,
    code: w.code,
    city: w.city ?? '',
    isDefault: w.isDefault,
    branch: w.branchId
      ? { id: w.branchId._id.toString(), name: w.branchId.name, code: w.branchId.code }
      : null,
  }));
}

export async function createWarehouse(
  businessId: string,
  userId: string,
  input: { branchId: string; name: string; code: string; city?: string },
) {
  const branch = await Branch.findOne({ _id: input.branchId, businessId }).lean();
  if (!branch) throw new BadRequestError('Invalid branchId for this business');

  const wh = await Warehouse.create({
    businessId,
    branchId: branch._id,
    name: input.name,
    code: input.code,
    city: input.city,
    isDefault: false,
  });

  await recordAuditLog({
    userId,
    businessId,
    action: 'warehouse.created',
    resourceType: 'Warehouse',
    resourceId: wh._id.toString(),
    metadata: { name: wh.name, code: wh.code },
  });

  return { id: wh._id.toString(), name: wh.name, code: wh.code };
}

// ─── PRODUCTS ─────────────────────────────────────────────────────────────────

export async function listProducts(
  businessId: string,
  filters: { search?: string; category?: string; lowStockOnly?: boolean },
) {
  const query: Record<string, unknown> = { businessId, isActive: true };
  if (filters.category && filters.category !== 'All') {
    query.category = filters.category;
  }
  if (filters.lowStockOnly) {
    query.$expr = { $lte: ['$stock', '$lowStockThreshold'] };
  }
  if (filters.search?.trim()) {
    const rx = { $regex: filters.search.trim(), $options: 'i' };
    query.$or = [{ name: rx }, { sku: rx }, { barcode: rx }, { hsn: rx }, { brand: rx }];
  }

  const docs = await Product.find(query).sort({ createdAt: -1 }).lean();
  return docs.map(formatProductDoc);
}

export async function getProductByBarcode(businessId: string, code: string) {
  const doc = await Product.findOne({
    businessId,
    isActive: true,
    $or: [{ barcode: code.trim() }, { sku: code.trim().toUpperCase() }],
  }).lean();
  if (!doc) throw new NotFoundError('No product matches that barcode or SKU');
  return formatProductDoc(doc);
}

function formatProductDoc(p: {
  _id: mongoose.Types.ObjectId;
  name: string;
  sku: string;
  barcode?: string;
  category: string;
  brand?: string;
  description?: string;
  unit: string;
  purchasePricePaise: number;
  sellingPricePaise: number;
  pricePaise: number;
  mrpPaise: number;
  hsn: string;
  gstCategory: string;
  gstRate: number;
  taxInclusive: boolean;
  images: string[];
  variants: Array<{ sku: string; name: string; pricePaise: number; stock: number }>;
  trackSerialNumbers: boolean;
  trackBatches: boolean;
  allowNegativeStock: boolean;
  stock: number;
  lowStockThreshold: number;
}) {
  return {
    id: p._id.toString(),
    name: p.name,
    sku: p.sku,
    barcode: p.barcode ?? '',
    category: p.category,
    brand: p.brand ?? '',
    description: p.description ?? '',
    unit: p.unit,
    purchasePricePaise: p.purchasePricePaise ?? 0,
    sellingPricePaise: p.sellingPricePaise || p.pricePaise,
    mrpPaise: p.mrpPaise ?? 0,
    hsn: p.hsn,
    gstCategory: p.gstCategory ?? 'taxable',
    gstRate: p.gstRate,
    taxInclusive: p.taxInclusive ?? false,
    images: p.images ?? [],
    variants: p.variants ?? [],
    trackSerialNumbers: p.trackSerialNumbers ?? false,
    trackBatches: p.trackBatches ?? false,
    allowNegativeStock: p.allowNegativeStock ?? false,
    stock: p.stock,
    lowStockThreshold: p.lowStockThreshold,
  };
}

export async function createProduct(
  businessId: string,
  userId: string,
  input: Record<string, unknown>,
) {
  await enforcePlanLimit(businessId, 'products');
  const categoryName = String(input.category);
  const slug = slugify(categoryName);
  let cat = await Category.findOne({ businessId, slug });
  if (!cat) {
    cat = await Category.create({ businessId, name: categoryName, slug });
  }

  const defaultWh = await ensureDefaultWarehouse(businessId);
  const warehouseId = input.warehouseId ? String(input.warehouseId) : defaultWh._id.toString();
  const wh = await Warehouse.findOne({ _id: warehouseId, businessId });
  if (!wh) throw new BadRequestError('Invalid warehouseId');

  const openingStock = Number(input.openingStock ?? 0);
  const sellingPricePaise = Number(input.sellingPricePaise ?? 0);
  const purchasePricePaise = Number(input.purchasePricePaise ?? 0);

  const product = await Product.create({
    businessId,
    branchId: wh.branchId,
    categoryId: cat._id,
    name: input.name,
    sku: input.sku,
    barcode: input.barcode || undefined,
    category: cat.name,
    brand: input.brand || undefined,
    description: input.description || undefined,
    unit: input.unit ?? 'pcs',
    purchasePricePaise,
    sellingPricePaise,
    pricePaise: sellingPricePaise,
    costPaise: purchasePricePaise,
    mrpPaise: Number(input.mrpPaise ?? sellingPricePaise),
    hsn: input.hsn,
    gstCategory: input.gstCategory ?? 'taxable',
    gstRate: input.gstRate ?? 18,
    taxInclusive: Boolean(input.taxInclusive),
    images: input.images ?? [],
    variants: input.variants ?? [],
    trackSerialNumbers: Boolean(input.trackSerialNumbers),
    trackBatches: Boolean(input.trackBatches),
    allowNegativeStock: Boolean(input.allowNegativeStock),
    stock: 0,
    lowStockThreshold: Number(input.lowStockThreshold ?? 10),
  });

  if (openingStock > 0) {
    await recordStockMovement(businessId, userId, {
      productId: product._id.toString(),
      warehouseId: wh._id.toString(),
      type: 'opening',
      quantity: openingStock,
      unitCostPaise: purchasePricePaise,
      note: 'Opening stock on product creation',
      serialNumbers: [],
    });
  }

  const fresh = await Product.findById(product._id).lean();
  return formatProductDoc(fresh!);
}

export async function updateProduct(
  businessId: string,
  productId: string,
  patch: Record<string, unknown>,
) {
  const product = await Product.findOne({ _id: productId, businessId, isActive: true });
  if (!product) throw new NotFoundError('Product not found');

  if (typeof patch.name === 'string') product.name = patch.name;
  if (typeof patch.sku === 'string') product.sku = patch.sku;
  if (patch.barcode !== undefined) product.barcode = String(patch.barcode || '');
  if (typeof patch.category === 'string') {
    const slug = slugify(patch.category);
    let cat = await Category.findOne({ businessId, slug });
    if (!cat) cat = await Category.create({ businessId, name: patch.category, slug });
    product.category = cat.name;
    product.categoryId = cat._id;
  }
  if (patch.brand !== undefined) product.brand = String(patch.brand || '');
  if (patch.description !== undefined) product.description = String(patch.description || '');
  if (typeof patch.unit === 'string') product.unit = patch.unit;
  if (typeof patch.purchasePricePaise === 'number') {
    product.purchasePricePaise = patch.purchasePricePaise;
    product.costPaise = patch.purchasePricePaise;
  }
  if (typeof patch.sellingPricePaise === 'number') {
    product.sellingPricePaise = patch.sellingPricePaise;
    product.pricePaise = patch.sellingPricePaise;
  }
  if (typeof patch.mrpPaise === 'number') product.mrpPaise = patch.mrpPaise;
  if (typeof patch.hsn === 'string') product.hsn = patch.hsn;
  if (typeof patch.gstCategory === 'string') {
    product.gstCategory = patch.gstCategory as typeof product.gstCategory;
  }
  if (typeof patch.gstRate === 'number') product.gstRate = patch.gstRate as typeof product.gstRate;
  if (typeof patch.taxInclusive === 'boolean') product.taxInclusive = patch.taxInclusive;
  if (Array.isArray(patch.variants)) product.variants = patch.variants as typeof product.variants;
  if (typeof patch.trackSerialNumbers === 'boolean') {
    product.trackSerialNumbers = patch.trackSerialNumbers;
  }
  if (typeof patch.trackBatches === 'boolean') product.trackBatches = patch.trackBatches;
  if (typeof patch.allowNegativeStock === 'boolean') {
    product.allowNegativeStock = patch.allowNegativeStock;
  }
  if (typeof patch.lowStockThreshold === 'number') {
    product.lowStockThreshold = patch.lowStockThreshold;
  }

  await product.save();
  return formatProductDoc(product.toObject());
}

// ─── TRANSACTION-SAFE STOCK OPERATIONS ────────────────────────────────────────

async function adjustWarehouseBalanceAtomic(params: {
  businessId: string;
  productId: string;
  branchId: mongoose.Types.ObjectId;
  warehouseId: mongoose.Types.ObjectId;
  delta: number;
  allowNegative: boolean;
}): Promise<number> {
  if (params.delta >= 0 || params.allowNegative) {
    const updated = await StockBalance.findOneAndUpdate(
      {
        businessId: params.businessId,
        productId: params.productId,
        warehouseId: params.warehouseId,
      },
      {
        $inc: { quantity: params.delta },
        $setOnInsert: { branchId: params.branchId },
      },
      { upsert: true, new: true },
    );
    return updated.quantity;
  }

  // Atomic check-and-decrement prevents overselling under concurrency
  const required = Math.abs(params.delta);
  const updated = await StockBalance.findOneAndUpdate(
    {
      businessId: params.businessId,
      productId: params.productId,
      warehouseId: params.warehouseId,
      quantity: { $gte: required },
    },
    { $inc: { quantity: params.delta } },
    { new: true },
  );

  if (!updated) {
    throw new AppError(
      'Insufficient stock in selected warehouse (overselling prevented)',
      400,
      'INSUFFICIENT_STOCK',
    );
  }
  return updated.quantity;
}

async function syncProductTotalStock(businessId: string, productId: string): Promise<number> {
  const agg = await StockBalance.aggregate([
    {
      $match: {
        businessId: new mongoose.Types.ObjectId(businessId),
        productId: new mongoose.Types.ObjectId(productId),
      },
    },
    { $group: { _id: null, total: { $sum: '$quantity' } } },
  ]);
  const total = agg[0]?.total ?? 0;
  await Product.updateOne({ _id: productId, businessId }, { $set: { stock: total } });
  return total;
}

export async function recordStockMovement(
  businessId: string,
  userId: string,
  input: {
    productId: string;
    warehouseId: string;
    toWarehouseId?: string;
    type: StockMovementType;
    quantity: number;
    unitCostPaise?: number;
    batchNumber?: string;
    expiryDate?: string;
    serialNumbers: string[];
    reference?: string;
    note?: string;
  },
) {
  const product = await Product.findOne({ _id: input.productId, businessId, isActive: true });
  if (!product) throw new NotFoundError('Product not found');

  const sourceWh = await Warehouse.findOne({ _id: input.warehouseId, businessId, isActive: true });
  if (!sourceWh) throw new NotFoundError('Source warehouse not found');

  const unitCostPaise = input.unitCostPaise ?? product.purchasePricePaise ?? 0;
  const expiryDateObj = input.expiryDate ? new Date(input.expiryDate) : null;

  if (input.type === 'transfer') {
    if (!input.toWarehouseId) {
      throw new BadRequestError('Destination warehouse is required for stock transfer');
    }
    if (input.toWarehouseId === input.warehouseId) {
      throw new BadRequestError('Source and destination warehouses must be different');
    }
    const destWh = await Warehouse.findOne({
      _id: input.toWarehouseId,
      businessId,
      isActive: true,
    });
    if (!destWh) throw new NotFoundError('Destination warehouse not found');

    const transferQty = Math.abs(input.quantity);
    const sourceAfter = await adjustWarehouseBalanceAtomic({
      businessId,
      productId: product._id.toString(),
      branchId: sourceWh.branchId,
      warehouseId: sourceWh._id,
      delta: -transferQty,
      allowNegative: product.allowNegativeStock,
    });

    const destAfter = await adjustWarehouseBalanceAtomic({
      businessId,
      productId: product._id.toString(),
      branchId: destWh.branchId,
      warehouseId: destWh._id,
      delta: transferQty,
      allowNegative: true,
    });

    const movement = await StockMovement.create({
      businessId,
      productId: product._id,
      branchId: sourceWh.branchId,
      warehouseId: sourceWh._id,
      toWarehouseId: destWh._id,
      type: 'transfer',
      quantityDelta: transferQty,
      balanceAfter: sourceAfter,
      unitCostPaise,
      totalValuePaise: transferQty * unitCostPaise,
      batchNumber: input.batchNumber,
      expiryDate: expiryDateObj,
      serialNumbers: input.serialNumbers,
      reference: input.reference,
      note: input.note ?? `Transferred ${transferQty} to ${destWh.name} (dest balance: ${destAfter})`,
      createdBy: userId,
    });

    await syncProductTotalStock(businessId, product._id.toString());
    return { movementId: movement._id.toString(), sourceBalance: sourceAfter, destBalance: destAfter };
  }

  // Compute signed delta for opening / stock_in / stock_out / adjustment
  const delta =
    input.type === 'stock_out'
      ? -Math.abs(input.quantity)
      : input.type === 'opening' || input.type === 'stock_in'
        ? Math.abs(input.quantity)
        : input.quantity;

  const balanceAfter = await adjustWarehouseBalanceAtomic({
    businessId,
    productId: product._id.toString(),
    branchId: sourceWh.branchId,
    warehouseId: sourceWh._id,
    delta,
    allowNegative: product.allowNegativeStock,
  });

  if (input.batchNumber) {
    await StockBatch.findOneAndUpdate(
      {
        businessId,
        productId: product._id,
        warehouseId: sourceWh._id,
        batchNumber: input.batchNumber,
      },
      {
        $inc: { quantity: delta },
        $setOnInsert: {
          branchId: sourceWh.branchId,
          expiryDate: expiryDateObj,
          costPaise: unitCostPaise,
        },
        ...(input.serialNumbers.length > 0
          ? { $addToSet: { serialNumbers: { $each: input.serialNumbers } } }
          : {}),
      },
      { upsert: true, new: true },
    );
  }

  const movement = await StockMovement.create({
    businessId,
    productId: product._id,
    branchId: sourceWh.branchId,
    warehouseId: sourceWh._id,
    type: input.type,
    quantityDelta: delta,
    balanceAfter,
    unitCostPaise,
    totalValuePaise: delta * unitCostPaise,
    batchNumber: input.batchNumber,
    expiryDate: expiryDateObj,
    serialNumbers: input.serialNumbers,
    reference: input.reference,
    note: input.note,
    createdBy: userId,
  });

  const totalStock = await syncProductTotalStock(businessId, product._id.toString());

  await recordAuditLog({
    userId,
    businessId,
    action: `inventory.${input.type}`,
    resourceType: 'Product',
    resourceId: product._id.toString(),
    metadata: { delta, balanceAfter, totalStock, warehouseId: sourceWh._id.toString() },
  });

  return { movementId: movement._id.toString(), balanceAfter, totalStock };
}

export async function getInventorySummary(businessId: string, allowedBranchIds: string[]) {
  await ensureDefaultWarehouse(businessId);
  const businessObjId = new mongoose.Types.ObjectId(businessId);

  const balanceMatch: Record<string, unknown> = { businessId: businessObjId };
  if (allowedBranchIds.length > 0) {
    balanceMatch.branchId = { $in: allowedBranchIds.map((id) => new mongoose.Types.ObjectId(id)) };
  }

  const balances = await StockBalance.find(balanceMatch)
    .populate<{ productId: { _id: mongoose.Types.ObjectId; name: string; sku: string; purchasePricePaise: number; sellingPricePaise: number; unit: string; lowStockThreshold: number } }>('productId', 'name sku purchasePricePaise sellingPricePaise unit lowStockThreshold')
    .populate<{ warehouseId: { _id: mongoose.Types.ObjectId; name: string; code: string } }>('warehouseId', 'name code')
    .populate<{ branchId: { _id: mongoose.Types.ObjectId; name: string; code: string } }>('branchId', 'name code')
    .lean();

  let totalUnits = 0;
  let totalValuationPaise = 0;
  let totalRetailValuePaise = 0;

  const formattedBalances = balances
    .filter((b) => b.productId && b.warehouseId)
    .map((b) => {
      const costPaise = b.productId.purchasePricePaise ?? 0;
      const sellPaise = b.productId.sellingPricePaise ?? 0;
      const valPaise = b.quantity * costPaise;
      totalUnits += b.quantity;
      totalValuationPaise += valPaise;
      totalRetailValuePaise += b.quantity * sellPaise;

      return {
        id: b._id.toString(),
        productId: b.productId._id.toString(),
        productName: b.productId.name,
        sku: b.productId.sku,
        unit: b.productId.unit,
        warehouseName: b.warehouseId.name,
        warehouseCode: b.warehouseId.code,
        branchName: b.branchId?.name ?? 'HQ',
        quantity: b.quantity,
        valuationPaise: valPaise,
        isLowStock: b.quantity <= (b.productId.lowStockThreshold ?? 10),
      };
    });

  return {
    totalUnits,
    totalValuationPaise,
    totalRetailValuePaise,
    balances: formattedBalances,
  };
}

export async function listStockMovements(businessId: string, productId?: string) {
  const query: Record<string, unknown> = { businessId };
  if (productId) query.productId = productId;

  const docs = await StockMovement.find(query)
    .populate<{ productId: { name: string; sku: string } }>('productId', 'name sku')
    .populate<{ warehouseId: { name: string; code: string } }>('warehouseId', 'name code')
    .populate<{ toWarehouseId: { name: string; code: string } | null }>('toWarehouseId', 'name code')
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  return docs.map((m) => ({
    id: m._id.toString(),
    productName: m.productId?.name ?? 'Product',
    sku: m.productId?.sku ?? '',
    warehouseName: m.warehouseId?.name ?? '',
    toWarehouseName: m.toWarehouseId?.name ?? null,
    type: m.type,
    quantityDelta: m.quantityDelta,
    balanceAfter: m.balanceAfter,
    totalValuePaise: m.totalValuePaise,
    batchNumber: m.batchNumber ?? null,
    expiryDate: m.expiryDate ? m.expiryDate.toISOString() : null,
    note: m.note ?? '',
    createdAt: m.createdAt.toISOString(),
  }));
}

export async function listBatchExpiryReport(businessId: string, withinDays = 90) {
  const cutoff = new Date(Date.now() + withinDays * 86400000);
  const docs = await StockBatch.find({
    businessId,
    quantity: { $gt: 0 },
    $or: [{ expiryDate: null }, { expiryDate: { $lte: cutoff } }],
  })
    .populate<{ productId: { name: string; sku: string } }>('productId', 'name sku')
    .populate<{ warehouseId: { name: string } }>('warehouseId', 'name')
    .sort({ expiryDate: 1 })
    .lean();

  const now = Date.now();
  return docs.map((b) => ({
    id: b._id.toString(),
    productName: b.productId?.name ?? '',
    sku: b.productId?.sku ?? '',
    warehouseName: b.warehouseId?.name ?? '',
    batchNumber: b.batchNumber,
    quantity: b.quantity,
    expiryDate: b.expiryDate ? b.expiryDate.toISOString() : null,
    isExpired: b.expiryDate ? b.expiryDate.getTime() < now : false,
    serialNumbers: b.serialNumbers,
  }));
}
