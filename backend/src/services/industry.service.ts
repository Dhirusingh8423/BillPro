import mongoose from 'mongoose';
import { Business, type BusinessCategory, type IBusinessModules } from '../models/Business.js';
import { Customer } from '../models/Customer.js';
import { CustomerPriceRule } from '../models/CustomerPriceRule.js';
import { DiningTable } from '../models/DiningTable.js';
import { InvoiceSequence } from '../models/InvoiceSequence.js';
import { KitchenTicket } from '../models/KitchenTicket.js';
import { Product } from '../models/Product.js';
import { ServiceRecord } from '../models/ServiceRecord.js';
import { User } from '../models/User.js';
import { AppError, BadRequestError, NotFoundError } from '../utils/errors.js';
import { getIndianFinancialYearCode } from './gst.service.js';
import { ensureDefaultWarehouse } from './inventory.service.js';
import { processPosCheckout } from './pos.service.js';

export async function assertBusinessSupports(
  businessId: string,
  allowedCategories: BusinessCategory[],
  moduleKey?: keyof IBusinessModules,
) {
  const business = await Business.findById(businessId).lean();
  if (!business) throw new NotFoundError('Business not found');

  const categoryAllowed = allowedCategories.includes(business.businessType);
  const moduleEnabled = moduleKey ? Boolean(business.modules?.[moduleKey]) : false;

  if (!categoryAllowed && !moduleEnabled) {
    throw new AppError(
      `This feature is not enabled for ${business.businessType} businesses`,
      403,
      'MODULE_NOT_ENABLED_FOR_BUSINESS',
    );
  }
  return business;
}

// ─── RESTAURANT & CAFE ────────────────────────────────────────────────────────

export async function listTables(businessId: string) {
  await assertBusinessSupports(businessId, ['restaurant', 'cafe'], 'restaurantPos');
  const docs = await DiningTable.find({ businessId }).sort({ tableNumber: 1 }).lean();
  return docs.map((t) => ({
    id: t._id.toString(),
    tableNumber: t.tableNumber,
    capacity: t.capacity,
    status: t.status,
    reservation: t.reservation ?? null,
    activeKotId: t.activeKotId?.toString() ?? null,
  }));
}

export async function createTable(
  businessId: string,
  input: { tableNumber: string; capacity: number; branchId?: string },
) {
  await assertBusinessSupports(businessId, ['restaurant', 'cafe'], 'restaurantPos');
  const wh = await ensureDefaultWarehouse(businessId);
  const table = await DiningTable.create({
    businessId,
    branchId: input.branchId || wh.branchId,
    tableNumber: input.tableNumber,
    capacity: input.capacity,
  });
  return { id: table._id.toString(), tableNumber: table.tableNumber, status: table.status };
}

export async function updateTableReservation(
  businessId: string,
  tableId: string,
  input: {
    status: 'available' | 'occupied' | 'reserved';
    guestName?: string;
    phone?: string;
    partySize?: number;
    reservedFor?: string;
  },
) {
  await assertBusinessSupports(businessId, ['restaurant', 'cafe'], 'restaurantPos');
  const table = await DiningTable.findOne({ _id: tableId, businessId });
  if (!table) throw new NotFoundError('Table not found');
  table.status = input.status;
  if (input.status === 'reserved') {
    table.reservation = {
      guestName: input.guestName,
      phone: input.phone,
      partySize: input.partySize,
      reservedFor: input.reservedFor ? new Date(input.reservedFor) : new Date(),
    };
  } else if (input.status === 'available') {
    table.reservation = undefined;
    table.activeKotId = null;
  }
  await table.save();
  return { id: table._id.toString(), status: table.status };
}

export async function listKots(businessId: string) {
  await assertBusinessSupports(businessId, ['restaurant', 'cafe'], 'restaurantPos');
  const docs = await KitchenTicket.find({ businessId, status: { $ne: 'billed' } })
    .sort({ createdAt: -1 })
    .lean();
  return docs.map((k) => ({
    id: k._id.toString(),
    kotNo: k.kotNo,
    tableNumber: k.tableNumber ?? 'Takeaway',
    waiterName: k.waiterName,
    serviceChargePercent: k.serviceChargePercent,
    splitCount: k.splitCount,
    status: k.status,
    items: k.items.map((i) => ({
      productId: i.productId.toString(),
      name: i.name,
      qty: i.qty,
      unitPricePaise: i.unitPricePaise,
      gstRate: i.gstRate,
      notes: i.notes ?? '',
    })),
    createdAt: k.createdAt.toISOString(),
  }));
}

export async function createKot(
  businessId: string,
  userId: string,
  input: {
    tableId?: string | null;
    serviceChargePercent?: number;
    splitCount?: number;
    items: Array<{ productId: string; qty: number; notes?: string }>;
  },
) {
  const business = await assertBusinessSupports(businessId, ['restaurant', 'cafe'], 'restaurantPos');
  const wh = await ensureDefaultWarehouse(businessId);
  const waiter = await User.findById(userId).select('name').lean();

  const table = input.tableId
    ? await DiningTable.findOne({ _id: input.tableId, businessId })
    : null;

  const prodDocs = await Product.find({
    _id: { $in: input.items.map((i) => i.productId) },
    businessId,
    isActive: true,
  }).lean();
  const prodMap = new Map(prodDocs.map((p) => [p._id.toString(), p]));

  const kotItems = input.items.map((line) => {
    const p = prodMap.get(line.productId);
    if (!p) throw new NotFoundError('Menu item not found');
    return {
      productId: p._id,
      name: p.name,
      qty: line.qty,
      unitPricePaise: p.sellingPricePaise || p.pricePaise,
      gstRate: p.gstRate,
      notes: line.notes,
    };
  });

  const fy = getIndianFinancialYearCode(new Date(), business.financialYearStartMonth || 4);
  const seq = await InvoiceSequence.findOneAndUpdate(
    { businessId, financialYear: fy, invoiceType: 'kot' },
    { $inc: { lastSeq: 1 } },
    { upsert: true, new: true },
  );
  const kotNo = `KOT-${String(seq.lastSeq).padStart(4, '0')}`;

  const kot = await KitchenTicket.create({
    businessId,
    branchId: table?.branchId ?? wh.branchId,
    tableId: table?._id ?? null,
    tableNumber: table?.tableNumber ?? 'Takeaway',
    kotNo,
    waiterId: userId,
    waiterName: waiter?.name ?? 'Waiter',
    items: kotItems,
    serviceChargePercent: input.serviceChargePercent ?? 5,
    splitCount: input.splitCount ?? 1,
    status: 'open',
  });

  if (table) {
    table.status = 'occupied';
    table.activeKotId = kot._id;
    await table.save();
  }

  return { id: kot._id.toString(), kotNo: kot.kotNo, status: kot.status };
}

export async function updateKotStatus(
  businessId: string,
  kotId: string,
  status: 'open' | 'preparing' | 'ready' | 'served',
) {
  await assertBusinessSupports(businessId, ['restaurant', 'cafe'], 'restaurantPos');
  const kot = await KitchenTicket.findOneAndUpdate(
    { _id: kotId, businessId },
    { $set: { status } },
    { new: true },
  );
  if (!kot) throw new NotFoundError('KOT not found');
  return { id: kot._id.toString(), status: kot.status };
}

export async function checkoutKot(params: {
  businessId: string;
  kotId: string;
  userId: string;
  userPermissions: string[];
  allowedBranchIds: string[];
  paymentMode: 'Cash' | 'UPI' | 'Card' | 'Bank Transfer';
}) {
  await assertBusinessSupports(params.businessId, ['restaurant', 'cafe'], 'restaurantPos');
  const kot = await KitchenTicket.findOne({ _id: params.kotId, businessId: params.businessId });
  if (!kot) throw new NotFoundError('KOT not found');
  if (kot.status === 'billed') throw new BadRequestError('KOT has already been billed');

  // Compute total including service charge so payment matches shared checkout engine
  let rawTotalPaise = 0;
  for (const item of kot.items) {
    const lineNet = item.unitPricePaise * item.qty;
    const gst = Math.round((lineNet * item.gstRate) / 100);
    rawTotalPaise += lineNet + gst;
  }
  const roundedTotal = Math.round(rawTotalPaise / 100) * 100;

  const result = await processPosCheckout({
    businessId: params.businessId,
    userId: params.userId,
    userPermissions: params.userPermissions,
    allowedBranchIds: params.allowedBranchIds,
    input: {
      branchId: kot.branchId.toString(),
      discountPercent: 0,
      applyRoundOff: true,
      finalize: true,
      allowCreditSale: false,
      dueDays: 0,
      payments: [{ mode: params.paymentMode, amountPaise: roundedTotal }],
      items: kot.items.map((i) => ({
        productId: i.productId.toString(),
        qty: i.qty,
        discountPercent: 0,
      })),
    },
  });

  kot.status = 'billed';
  kot.invoiceId = new mongoose.Types.ObjectId(result.invoice.id);
  await kot.save();

  if (kot.tableId) {
    await DiningTable.updateOne(
      { _id: kot.tableId },
      { $set: { status: 'available', activeKotId: null } },
    );
  }

  return result;
}

// ─── ELECTRONICS WARRANTY & SERVICES WORK ORDERS / QUOTATIONS ─────────────────

export async function listServiceRecords(businessId: string) {
  await assertBusinessSupports(businessId, ['electronics', 'service', 'agency']);
  const docs = await ServiceRecord.find({ businessId }).sort({ createdAt: -1 }).lean();
  return docs.map((r) => ({
    id: r._id.toString(),
    recordType: r.recordType,
    recordNo: r.recordNo,
    customerName: r.customerName,
    productName: r.productName,
    serialNumber: r.serialNumber ?? '',
    warrantyExpiresAt: r.warrantyExpiresAt ? r.warrantyExpiresAt.toISOString() : null,
    hoursLogged: r.hoursLogged,
    hourlyRatePaise: r.hourlyRatePaise,
    totalPaise: r.totalPaise,
    status: r.status,
    notes: r.notes ?? '',
  }));
}

export async function createServiceRecord(
  businessId: string,
  userId: string,
  input: {
    recordType: 'warranty_claim' | 'quotation' | 'work_order';
    customerId?: string | null;
    customerName: string;
    productName: string;
    serialNumber?: string;
    warrantyExpiresAt?: string;
    hoursLogged?: number;
    hourlyRatePaise?: number;
    totalPaise?: number;
    notes?: string;
  },
) {
  const business = await assertBusinessSupports(businessId, ['electronics', 'service', 'agency']);
  const fy = getIndianFinancialYearCode(new Date(), business.financialYearStartMonth || 4);
  const seq = await InvoiceSequence.findOneAndUpdate(
    { businessId, financialYear: fy, invoiceType: input.recordType },
    { $inc: { lastSeq: 1 } },
    { upsert: true, new: true },
  );
  const prefix =
    input.recordType === 'quotation'
      ? 'QT'
      : input.recordType === 'work_order'
        ? 'WO'
        : 'WR';
  const recordNo = `${prefix}/${fy}/${String(seq.lastSeq).padStart(4, '0')}`;

  const hours = input.hoursLogged ?? 0;
  const rate = input.hourlyRatePaise ?? 0;
  const computedTotal =
    input.totalPaise && input.totalPaise > 0
      ? input.totalPaise
      : Math.round(hours * rate);

  const rec = await ServiceRecord.create({
    businessId,
    recordType: input.recordType,
    recordNo,
    customerId: input.customerId || null,
    customerName: input.customerName,
    productName: input.productName,
    serialNumber: input.serialNumber,
    warrantyExpiresAt: input.warrantyExpiresAt ? new Date(input.warrantyExpiresAt) : null,
    hoursLogged: hours,
    hourlyRatePaise: rate,
    totalPaise: computedTotal,
    notes: input.notes,
    createdBy: userId,
  });

  return { id: rec._id.toString(), recordNo: rec.recordNo, totalPaise: rec.totalPaise };
}

export async function updateServiceRecordStatus(
  businessId: string,
  recordId: string,
  status: 'open' | 'in_progress' | 'completed' | 'billed',
) {
  await assertBusinessSupports(businessId, ['electronics', 'service', 'agency']);
  const rec = await ServiceRecord.findOneAndUpdate(
    { _id: recordId, businessId },
    { $set: { status } },
    { new: true },
  );
  if (!rec) throw new NotFoundError('Service record not found');
  return { id: rec._id.toString(), status: rec.status };
}

// ─── WHOLESALE CUSTOMER-SPECIFIC PRICING & BULK TIERS ─────────────────────────

export async function listWholesalePriceRules(businessId: string) {
  await assertBusinessSupports(businessId, ['wholesale', 'distributor']);
  const docs = await CustomerPriceRule.find({ businessId })
    .populate<{ customerId: { name: string } }>('customerId', 'name')
    .populate<{ productId: { name: string; sku: string; sellingPricePaise: number } }>(
      'productId',
      'name sku sellingPricePaise',
    )
    .lean();

  return docs.map((d) => ({
    id: d._id.toString(),
    customerName: d.customerId?.name ?? '',
    productName: d.productId?.name ?? '',
    sku: d.productId?.sku ?? '',
    standardPricePaise: d.productId?.sellingPricePaise ?? 0,
    customPricePaise: d.customPricePaise,
    minQty: d.minQty,
  }));
}

export async function upsertWholesalePriceRule(
  businessId: string,
  input: { customerId: string; productId: string; customPricePaise: number; minQty: number },
) {
  await assertBusinessSupports(businessId, ['wholesale', 'distributor']);
  const [cust, prod] = await Promise.all([
    Customer.findOne({ _id: input.customerId, businessId }).lean(),
    Product.findOne({ _id: input.productId, businessId }).lean(),
  ]);
  if (!cust || !prod) throw new NotFoundError('Customer or product not found');

  const rule = await CustomerPriceRule.findOneAndUpdate(
    { businessId, customerId: cust._id, productId: prod._id },
    { $set: { customPricePaise: input.customPricePaise, minQty: input.minQty } },
    { upsert: true, new: true },
  );
  return { id: rule._id.toString(), customPricePaise: rule.customPricePaise };
}
