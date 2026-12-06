import mongoose from 'mongoose';
import { Branch } from '../models/Branch.js';
import { Business } from '../models/Business.js';
import { Customer, type ICustomer } from '../models/Customer.js';
import { HeldCart } from '../models/HeldCart.js';
import { Invoice, type IInvoiceItem, type IInvoicePaymentSplit } from '../models/Invoice.js';
import { PartyLedgerEntry } from '../models/PartyLedgerEntry.js';
import { Payment } from '../models/Payment.js';
import { Product } from '../models/Product.js';
import { StockBalance } from '../models/StockBalance.js';
import { StockMovement } from '../models/StockMovement.js';
import { AppError, BadRequestError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { recordAuditLog } from './audit.service.js';
import { ensureDefaultWarehouse } from './inventory.service.js';

export interface CheckoutInput {
  idempotencyKey?: string;
  branchId?: string;
  warehouseId?: string;
  customerId?: string | null;
  discountPercent: number;
  applyRoundOff: boolean;
  finalize: boolean;
  allowCreditSale: boolean;
  dueDays: number;
  payments: IInvoicePaymentSplit[];
  items: Array<{
    productId: string;
    qty: number;
    unitPricePaise?: number;
    discountPercent: number;
  }>;
}

async function generateNextInvoiceNumber(businessId: string, branchId: mongoose.Types.ObjectId) {
  const [business, branch] = await Promise.all([
    Business.findByIdAndUpdate(
      businessId,
      { $inc: { 'invoiceSettings.nextNumber': 1 } },
      { new: false },
    ),
    Branch.findById(branchId).lean(),
  ]);

  const prefix =
    branch?.settings?.invoicePrefixOverride || business?.invoiceSettings?.prefix || 'BP';
  const seq = business?.invoiceSettings?.nextNumber ?? 1;
  return `${prefix}-${String(seq).padStart(4, '0')}`;
}

export async function processPosCheckout(params: {
  businessId: string;
  userId: string;
  userPermissions: string[];
  allowedBranchIds: string[];
  input: CheckoutInput;
}) {
  const { businessId, userId, userPermissions, allowedBranchIds, input } = params;

  // 1. Idempotency check — prevent duplicate checkouts
  if (input.idempotencyKey) {
    const existing = await Invoice.findOne({
      businessId,
      idempotencyKey: input.idempotencyKey,
    }).lean();
    if (existing) {
      return {
        idempotentReplay: true,
        invoice: formatInvoiceSummary(existing),
      };
    }
  }

  // 2. Resolve branch & warehouse
  const defaultWh = await ensureDefaultWarehouse(businessId);
  const warehouse = input.warehouseId
    ? await (await import('../models/Warehouse.js')).Warehouse.findOne({
        _id: input.warehouseId,
        businessId,
        isActive: true,
      })
    : defaultWh;
  if (!warehouse) throw new NotFoundError('Warehouse not found');

  const branchId = input.branchId ? new mongoose.Types.ObjectId(input.branchId) : warehouse.branchId;
  if (allowedBranchIds.length > 0 && !allowedBranchIds.includes(branchId.toString())) {
    throw new ForbiddenError('You are not authorized to bill for this branch', 'BRANCH_ACCESS_DENIED');
  }

  const business = await Business.findById(businessId).lean();
  if (!business) throw new NotFoundError('Business not found');

  // 3. Resolve customer snapshot
  let customerDoc: ICustomer | null = null;
  if (input.customerId) {
    customerDoc = await Customer.findOne({ _id: input.customerId, businessId, isActive: true });
    if (!customerDoc) throw new NotFoundError('Customer not found');
  }

  const customerGstin = customerDoc?.gstin;
  const businessState = business.stateCode || (business.gstin ? business.gstin.slice(0, 2) : '');
  const customerState = customerGstin ? customerGstin.slice(0, 2) : '';
  const isInterState = Boolean(businessState && customerState && businessState !== customerState);

  // 4. Load products, verify price-edit permission, validate stock, and calculate exact integer paise
  const canEditPrice =
    userPermissions.includes('*') || userPermissions.includes('sales.price_edit');

  const productIds = input.items.map((i) => i.productId);
  const productDocs = await Product.find({
    _id: { $in: productIds },
    businessId,
    isActive: true,
  });
  const productMap = new Map(productDocs.map((p) => [p._id.toString(), p]));

  let subtotalPaise = 0;
  let totalDiscountPaise = 0;
  let taxablePaise = 0;
  let cgstPaise = 0;
  let sgstPaise = 0;
  let igstPaise = 0;

  const snapshotItems: IInvoiceItem[] = [];

  for (const line of input.items) {
    const prod = productMap.get(line.productId);
    if (!prod) throw new NotFoundError(`Product ${line.productId} not found`);

    const catalogPrice = prod.sellingPricePaise || prod.pricePaise;
    const unitPrice = line.unitPricePaise ?? catalogPrice;
    if (unitPrice !== catalogPrice && !canEditPrice) {
      throw new ForbiddenError('Missing permission to edit unit prices', 'PERMISSION_DENIED');
    }

    // Validate stock before finalization
    if (input.finalize && !prod.allowNegativeStock) {
      const bal = await StockBalance.findOne({
        businessId,
        productId: prod._id,
        warehouseId: warehouse._id,
      }).lean();
      const available = bal?.quantity ?? 0;
      if (available < line.qty) {
        throw new AppError(
          `Insufficient stock for ${prod.name} (available: ${available}, requested: ${line.qty})`,
          400,
          'INSUFFICIENT_STOCK',
        );
      }
    }

    const lineGross = unitPrice * line.qty;
    const effectiveDiscountPct = line.discountPercent > 0 ? line.discountPercent : input.discountPercent;
    const lineDiscount = Math.round((lineGross * effectiveDiscountPct) / 100);
    const netAmount = Math.max(0, lineGross - lineDiscount);

    const gstRate = prod.gstCategory === 'taxable' ? prod.gstRate : 0;
    let lineTaxable = netAmount;
    let lineGst = 0;

    if (prod.taxInclusive && gstRate > 0) {
      lineTaxable = Math.round((netAmount * 100) / (100 + gstRate));
      lineGst = netAmount - lineTaxable;
    } else if (gstRate > 0) {
      lineTaxable = netAmount;
      lineGst = Math.round((lineTaxable * gstRate) / 100);
    }

    let lineCgst = 0;
    let lineSgst = 0;
    let lineIgst = 0;
    if (isInterState) {
      lineIgst = lineGst;
    } else {
      lineCgst = Math.floor(lineGst / 2);
      lineSgst = lineGst - lineCgst;
    }

    const lineTotalPaise = lineTaxable + lineGst;

    subtotalPaise += lineGross;
    totalDiscountPaise += lineDiscount;
    taxablePaise += lineTaxable;
    cgstPaise += lineCgst;
    sgstPaise += lineSgst;
    igstPaise += lineIgst;

    snapshotItems.push({
      productId: prod._id,
      sku: prod.sku,
      name: prod.name,
      category: prod.category,
      hsn: prod.hsn,
      qty: line.qty,
      unitPricePaise: unitPrice,
      discountPaise: lineDiscount,
      taxablePaise: lineTaxable,
      gstRate,
      taxInclusive: prod.taxInclusive,
      cgstPaise: lineCgst,
      sgstPaise: lineSgst,
      igstPaise: lineIgst,
      lineTotalPaise,
    });
  }

  const gstPaise = cgstPaise + sgstPaise + igstPaise;
  const rawTotalPaise = taxablePaise + gstPaise;
  const roundOffPaise = input.applyRoundOff
    ? Math.round(rawTotalPaise / 100) * 100 - rawTotalPaise
    : 0;
  const totalPaise = rawTotalPaise + roundOffPaise;

  // 5. Payment allocation & credit sale validation
  const validPayments = input.payments.filter((p) => p.amountPaise > 0);
  const totalTenderedPaise = validPayments.reduce((s, p) => s + p.amountPaise, 0);
  const paidPaise = Math.min(totalTenderedPaise, totalPaise);
  const changePaise = Math.max(0, totalTenderedPaise - totalPaise);
  const balanceDuePaise = Math.max(0, totalPaise - paidPaise);

  if (input.finalize && balanceDuePaise > 0 && !input.allowCreditSale) {
    throw new BadRequestError(
      `Payment of ${paidPaise} paise is less than grand total ${totalPaise} paise`,
    );
  }
  if (input.finalize && balanceDuePaise > 0 && !customerDoc) {
    throw new BadRequestError('Credit or partial sales require selecting a customer');
  }

  const paymentMode =
    validPayments.length === 0
      ? 'Credit'
      : validPayments.length > 1
        ? 'Split'
        : validPayments[0].mode;

  const status = !input.finalize
    ? 'Draft'
    : balanceDuePaise === 0
      ? 'Paid'
      : 'Pending';

  const invoiceNo = input.finalize
    ? await generateNextInvoiceNumber(businessId, branchId)
    : `DRAFT-${Date.now().toString().slice(-6)}`;

  const issuedAt = new Date();
  const dueAt = new Date(issuedAt.getTime() + input.dueDays * 86400000);

  const invoice = await Invoice.create({
    businessId,
    branchId,
    warehouseId: warehouse._id,
    customerId: customerDoc?._id ?? null,
    customerName: customerDoc?.name ?? 'Walk-in Customer',
    customerPhone: customerDoc?.phone,
    customerGstin: customerDoc?.gstin,
    invoiceNo,
    idempotencyKey: input.idempotencyKey,
    issuedAt,
    dueAt,
    isInterState,
    paymentMode,
    payments: validPayments,
    subtotalPaise,
    discountPaise: totalDiscountPaise,
    taxablePaise,
    cgstPaise,
    sgstPaise,
    igstPaise,
    gstPaise,
    roundOffPaise,
    totalPaise,
    paidPaise,
    balanceDuePaise,
    status,
    items: snapshotItems,
    createdBy: userId,
  });

  // 6. On Finalization: Deduct stock atomically, record payments, and update customer ledger
  if (input.finalize) {
    for (const item of snapshotItems) {
      if (!item.productId) continue;
      const prod = productMap.get(item.productId.toString())!;

      const filter: Record<string, unknown> = {
        businessId,
        productId: prod._id,
        warehouseId: warehouse._id,
      };
      if (!prod.allowNegativeStock) {
        filter.quantity = { $gte: item.qty };
      }

      const updatedBal = await StockBalance.findOneAndUpdate(
        filter,
        { $inc: { quantity: -item.qty }, $setOnInsert: { branchId } },
        { upsert: prod.allowNegativeStock, new: true },
      );

      if (!updatedBal) {
        throw new AppError(`Insufficient stock for ${prod.name}`, 400, 'INSUFFICIENT_STOCK');
      }

      await StockMovement.create({
        businessId,
        productId: prod._id,
        branchId,
        warehouseId: warehouse._id,
        type: 'stock_out',
        quantityDelta: -item.qty,
        balanceAfter: updatedBal.quantity,
        unitCostPaise: prod.purchasePricePaise ?? 0,
        totalValuePaise: -item.qty * (prod.purchasePricePaise ?? 0),
        reference: invoiceNo,
        note: `POS Sale ${invoiceNo}`,
        createdBy: userId,
      });

      const agg = await StockBalance.aggregate([
        {
          $match: {
            businessId: new mongoose.Types.ObjectId(businessId),
            productId: prod._id,
          },
        },
        { $group: { _id: null, total: { $sum: '$quantity' } } },
      ]);
      await Product.updateOne({ _id: prod._id }, { $set: { stock: agg[0]?.total ?? 0 } });
    }

    // Record split payments
    let remainingToAllocate = paidPaise;
    for (const pay of validPayments) {
      const allocated = Math.min(pay.amountPaise, remainingToAllocate);
      if (allocated <= 0) continue;
      remainingToAllocate -= allocated;

      await Payment.create({
        businessId,
        branchId,
        invoiceId: invoice._id,
        invoiceNo,
        customerName: invoice.customerName,
        amountPaise: allocated,
        mode: pay.mode,
        status: 'Settled',
        paidAt: issuedAt,
      });
    }

    // Update customer totals & ledger
    if (customerDoc) {
      customerDoc.totalSpentPaise += totalPaise;
      customerDoc.ordersCount += 1;
      customerDoc.outstandingPaise += balanceDuePaise;
      await customerDoc.save();

      await PartyLedgerEntry.create({
        businessId,
        partyType: 'customer',
        partyId: customerDoc._id,
        entryType: 'invoice',
        referenceNo: invoiceNo,
        debitPaise: totalPaise,
        creditPaise: 0,
        balanceAfterPaise: customerDoc.outstandingPaise + paidPaise,
        note: `POS Invoice ${invoiceNo}`,
        entryDate: issuedAt,
      });

      if (paidPaise > 0) {
        await PartyLedgerEntry.create({
          businessId,
          partyType: 'customer',
          partyId: customerDoc._id,
          entryType: 'payment_received',
          referenceNo: invoiceNo,
          debitPaise: 0,
          creditPaise: paidPaise,
          balanceAfterPaise: customerDoc.outstandingPaise,
          note: `Payment against ${invoiceNo} (${paymentMode})`,
          entryDate: issuedAt,
        });
      }
    }

    await recordAuditLog({
      userId,
      businessId,
      action: 'pos.invoice_finalized',
      resourceType: 'Invoice',
      resourceId: invoice._id.toString(),
      metadata: { invoiceNo, totalPaise, paidPaise, balanceDuePaise, paymentMode },
    });
  }

  return {
    idempotentReplay: false,
    changePaise,
    invoice: formatInvoiceSummary(invoice.toObject()),
  };
}

function formatInvoiceSummary(inv: {
  _id: mongoose.Types.ObjectId;
  invoiceNo: string;
  invoiceType?: string;
  financialYear?: string;
  placeOfSupplyCode?: string;
  reverseCharge?: boolean;
  linkedInvoiceNo?: string;
  customerName: string;
  customerGstin?: string;
  issuedAt: Date;
  dueAt: Date;
  paymentMode: string;
  subtotalPaise?: number;
  discountPaise?: number;
  taxablePaise: number;
  cgstPaise?: number;
  sgstPaise?: number;
  igstPaise?: number;
  cessPaise?: number;
  gstPaise: number;
  roundOffPaise?: number;
  totalPaise: number;
  paidPaise: number;
  balanceDuePaise?: number;
  status: string;
  items: IInvoiceItem[];
  payments?: IInvoicePaymentSplit[];
}) {
  return {
    id: inv._id.toString(),
    invoiceNo: inv.invoiceNo,
    invoiceType: inv.invoiceType ?? 'tax_invoice',
    financialYear: inv.financialYear ?? '26-27',
    placeOfSupplyCode: inv.placeOfSupplyCode ?? '27',
    reverseCharge: Boolean(inv.reverseCharge),
    linkedInvoiceNo: inv.linkedInvoiceNo ?? null,
    customerName: inv.customerName,
    customerGstin: inv.customerGstin ?? null,
    issuedAt: inv.issuedAt.toISOString(),
    dueAt: inv.dueAt.toISOString(),
    paymentMode: inv.paymentMode,
    subtotalPaise: inv.subtotalPaise ?? inv.taxablePaise,
    discountPaise: inv.discountPaise ?? 0,
    taxablePaise: inv.taxablePaise,
    cgstPaise: inv.cgstPaise ?? Math.floor(inv.gstPaise / 2),
    sgstPaise: inv.sgstPaise ?? inv.gstPaise - Math.floor(inv.gstPaise / 2),
    igstPaise: inv.igstPaise ?? 0,
    cessPaise: inv.cessPaise ?? 0,
    gstPaise: inv.gstPaise,
    roundOffPaise: inv.roundOffPaise ?? 0,
    totalPaise: inv.totalPaise,
    paidPaise: inv.paidPaise,
    balanceDuePaise: inv.balanceDuePaise ?? Math.max(0, inv.totalPaise - inv.paidPaise),
    status: inv.status,
    items: inv.items,
    payments: inv.payments ?? [],
  };
}

export async function listInvoices(
  businessId: string,
  allowedBranchIds: string[],
  filters: { search?: string; status?: string; invoiceType?: string },
) {
  const query: Record<string, unknown> = { businessId };
  if (allowedBranchIds.length > 0) {
    query.branchId = { $in: allowedBranchIds };
  }
  if (filters.status && filters.status !== 'All') {
    query.status = filters.status;
  }
  if (filters.invoiceType && filters.invoiceType !== 'All') {
    query.invoiceType = filters.invoiceType;
  }
  if (filters.search?.trim()) {
    const rx = { $regex: filters.search.trim(), $options: 'i' };
    query.$or = [{ invoiceNo: rx }, { customerName: rx }, { customerGstin: rx }];
  }

  const docs = await Invoice.find(query).sort({ issuedAt: -1 }).limit(100).lean();
  return docs.map(formatInvoiceSummary);
}

export async function finalizeDraftInvoice(
  businessId: string,
  invoiceId: string,
  userId: string,
  userPermissions: string[],
  allowedBranchIds: string[],
) {
  const draft = await Invoice.findOne({ _id: invoiceId, businessId });
  if (!draft) throw new NotFoundError('Invoice not found');
  if (draft.status !== 'Draft') {
    throw new AppError('Finalized invoices are immutable and cannot be modified', 403, 'INVOICE_IMMUTABLE');
  }

  const result = await processPosCheckout({
    businessId,
    userId,
    userPermissions,
    allowedBranchIds,
    input: {
      branchId: draft.branchId.toString(),
      warehouseId: draft.warehouseId?.toString(),
      customerId: draft.customerId?.toString() ?? null,
      discountPercent: 0,
      applyRoundOff: draft.roundOffPaise !== 0,
      finalize: true,
      allowCreditSale: draft.balanceDuePaise > 0,
      dueDays: 7,
      payments: draft.payments,
      items: draft.items.map((i) => ({
        productId: i.productId!.toString(),
        qty: i.qty,
        unitPricePaise: i.unitPricePaise,
        discountPercent: 0,
      })),
    },
  });

  await Invoice.deleteOne({ _id: draft._id });
  return result;
}

export async function listHeldCarts(businessId: string) {
  const docs = await HeldCart.find({ businessId }).sort({ createdAt: -1 }).limit(20).lean();
  return docs.map((c) => ({
    id: c._id.toString(),
    label: c.label,
    customerId: c.customerId?.toString() ?? null,
    discountPercent: c.discountPercent,
    items: c.items.map((i) => ({
      productId: i.productId.toString(),
      name: i.name,
      sku: i.sku,
      qty: i.qty,
      unitPricePaise: i.unitPricePaise,
      gstRate: i.gstRate,
    })),
    createdAt: c.createdAt.toISOString(),
  }));
}

export async function createHeldCart(
  businessId: string,
  userId: string,
  input: {
    branchId?: string;
    label: string;
    customerId?: string | null;
    discountPercent: number;
    items: Array<{
      productId: string;
      name: string;
      sku: string;
      qty: number;
      unitPricePaise: number;
      gstRate: number;
    }>;
  },
) {
  const wh = await ensureDefaultWarehouse(businessId);
  const cart = await HeldCart.create({
    businessId,
    branchId: input.branchId || wh.branchId,
    label: input.label,
    customerId: input.customerId || null,
    discountPercent: input.discountPercent,
    items: input.items,
    createdBy: userId,
  });
  return { id: cart._id.toString(), label: cart.label };
}

export async function deleteHeldCart(businessId: string, cartId: string) {
  await HeldCart.deleteOne({ _id: cartId, businessId });
  return { deleted: true };
}
