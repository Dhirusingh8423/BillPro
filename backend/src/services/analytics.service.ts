import mongoose from 'mongoose';
import { Branch } from '../models/Branch.js';
import { Invoice } from '../models/Invoice.js';
import { JournalEntry } from '../models/JournalEntry.js';
import { Payment } from '../models/Payment.js';
import { Product } from '../models/Product.js';
import { Purchase } from '../models/Purchase.js';
import { StockBalance } from '../models/StockBalance.js';
import { StockBatch } from '../models/StockBatch.js';
import { User } from '../models/User.js';
import { BadRequestError } from '../utils/errors.js';

export async function getComprehensiveAnalytics(params: {
  businessId: string;
  branchId?: string;
  startDate?: string;
  endDate?: string;
}) {
  const businessObjId = new mongoose.Types.ObjectId(params.businessId);
  const branchFilter: Record<string, unknown> = {};
  if (params.branchId && params.branchId !== 'all') {
    if (!mongoose.isValidObjectId(params.branchId)) {
      throw new BadRequestError('Invalid branchId');
    }
    branchFilter.branchId = new mongoose.Types.ObjectId(params.branchId);
  }

  const dateFilter: Record<string, Date> = {};
  if (params.startDate) dateFilter.$gte = new Date(params.startDate);
  if (params.endDate) {
    const end = new Date(params.endDate);
    end.setHours(23, 59, 59, 999);
    dateFilter.$lte = end;
  }

  const invMatch: Record<string, unknown> = {
    businessId: businessObjId,
    ...branchFilter,
    status: { $in: ['Paid', 'Pending', 'Overdue'] },
    invoiceType: { $ne: 'credit_note' },
    ...(Object.keys(dateFilter).length > 0 ? { issuedAt: dateFilter } : {}),
  };

  const purMatch: Record<string, unknown> = {
    businessId: businessObjId,
    ...branchFilter,
    goodsReceiptConfirmed: true,
    purchaseType: { $ne: 'purchase_return' },
    ...(Object.keys(dateFilter).length > 0 ? { issuedAt: dateFilter } : {}),
  };

  const [
    dailySalesRaw,
    monthlySalesRaw,
    annualSalesRaw,
    salesByBranchRaw,
    salesByCashierRaw,
    salesByProductRaw,
    salesByCustomerRaw,
    gstSalesAgg,
    gstPurchaseAgg,
    hsnSummaryRaw,
    expenseAgg,
    paymentsAgg,
    purchasePaidAgg,
    allProducts,
    stockBalances,
    expiryBatches,
    branches,
    users,
  ] = await Promise.all([
    Invoice.aggregate([
      { $match: invMatch },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$issuedAt' } },
          salesPaise: { $sum: '$totalPaise' },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Invoice.aggregate([
      { $match: invMatch },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$issuedAt' } },
          salesPaise: { $sum: '$totalPaise' },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Invoice.aggregate([
      { $match: invMatch },
      {
        $group: {
          _id: { $dateToString: { format: '%Y', date: '$issuedAt' } },
          salesPaise: { $sum: '$totalPaise' },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Invoice.aggregate([
      { $match: invMatch },
      {
        $group: {
          _id: '$branchId',
          salesPaise: { $sum: '$totalPaise' },
          count: { $sum: 1 },
        },
      },
      { $sort: { salesPaise: -1 } },
    ]),
    Invoice.aggregate([
      { $match: invMatch },
      {
        $group: {
          _id: '$createdBy',
          salesPaise: { $sum: '$totalPaise' },
          count: { $sum: 1 },
        },
      },
      { $sort: { salesPaise: -1 } },
    ]),
    Invoice.aggregate([
      { $match: invMatch },
      { $unwind: '$items' },
      {
        $group: {
          _id: { productId: '$items.productId', name: '$items.name' },
          unitsSold: { $sum: '$items.qty' },
          revenuePaise: { $sum: '$items.lineTotalPaise' },
          taxablePaise: { $sum: '$items.taxablePaise' },
        },
      },
      { $sort: { unitsSold: -1 } },
    ]),
    Invoice.aggregate([
      { $match: invMatch },
      {
        $group: {
          _id: '$customerName',
          customerId: { $first: '$customerId' },
          salesPaise: { $sum: '$totalPaise' },
          count: { $sum: 1 },
        },
      },
      { $sort: { salesPaise: -1 } },
      { $limit: 15 },
    ]),
    Invoice.aggregate([
      { $match: invMatch },
      {
        $group: {
          _id: null,
          totalSalesPaise: { $sum: '$totalPaise' },
          taxableSalesPaise: { $sum: '$taxablePaise' },
          cgstPaise: { $sum: '$cgstPaise' },
          sgstPaise: { $sum: '$sgstPaise' },
          igstPaise: { $sum: '$igstPaise' },
          cessPaise: { $sum: '$cessPaise' },
          totalGstPaise: { $sum: '$gstPaise' },
          receivablesPaise: { $sum: '$balanceDuePaise' },
        },
      },
    ]),
    Purchase.aggregate([
      { $match: purMatch },
      {
        $group: {
          _id: null,
          taxablePaise: { $sum: '$taxablePaise' },
          cgstPaise: { $sum: '$cgstPaise' },
          sgstPaise: { $sum: '$sgstPaise' },
          igstPaise: { $sum: '$igstPaise' },
          totalGstPaise: { $sum: '$gstPaise' },
          payablesPaise: { $sum: '$balanceDuePaise' },
        },
      },
    ]),
    Invoice.aggregate([
      { $match: invMatch },
      { $unwind: '$items' },
      {
        $group: {
          _id: { hsn: { $ifNull: ['$items.hsn', 'N/A'] }, gstRate: '$items.gstRate' },
          qty: { $sum: '$items.qty' },
          taxablePaise: { $sum: '$items.taxablePaise' },
          cgstPaise: { $sum: '$items.cgstPaise' },
          sgstPaise: { $sum: '$items.sgstPaise' },
          igstPaise: { $sum: '$items.igstPaise' },
        },
      },
      { $sort: { taxablePaise: -1 } },
    ]),
    JournalEntry.aggregate([
      {
        $match: {
          businessId: businessObjId,
          ...branchFilter,
          status: { $in: ['posted', 'reversed'] },
          ...(Object.keys(dateFilter).length > 0 ? { entryDate: dateFilter } : {}),
        },
      },
      { $unwind: '$lines' },
      { $match: { 'lines.accountType': 'expense' } },
      {
        $group: {
          _id: null,
          expensesPaise: { $sum: { $subtract: ['$lines.debitPaise', '$lines.creditPaise'] } },
        },
      },
    ]),
    Payment.aggregate([
      {
        $match: {
          businessId: businessObjId,
          ...branchFilter,
          ...(Object.keys(dateFilter).length > 0 ? { paidAt: dateFilter } : {}),
        },
      },
      { $group: { _id: null, inflowPaise: { $sum: '$amountPaise' } } },
    ]),
    Purchase.aggregate([
      { $match: purMatch },
      { $group: { _id: null, outflowPaise: { $sum: '$paidPaise' } } },
    ]),
    Product.find({ businessId: businessObjId, isActive: true }).lean(),
    StockBalance.find({ businessId: businessObjId, ...branchFilter }).lean(),
    StockBatch.find({
      businessId: businessObjId,
      quantity: { $gt: 0 },
      expiryDate: { $ne: null, $lte: new Date(Date.now() + 90 * 86400000) },
    })
      .populate<{ productId: { name: string; sku: string } }>('productId', 'name sku')
      .sort({ expiryDate: 1 })
      .lean(),
    Branch.find({ businessId: businessObjId }).select('name code').lean(),
    User.find({}).select('name').lean(),
  ]);

  const branchMap = new Map(branches.map((b) => [b._id.toString(), `${b.name} (${b.code})`]));
  const userMap = new Map(users.map((u) => [u._id.toString(), u.name]));
  const productCostMap = new Map(allProducts.map((p) => [p._id.toString(), p.purchasePricePaise ?? 0]));

  // Compute COGS & fast/slow/dead stock
  const soldQtyMap = new Map<string, number>();
  let cogsPaise = 0;
  for (const row of salesByProductRaw) {
    const pid = row._id.productId ? row._id.productId.toString() : '';
    if (pid) {
      soldQtyMap.set(pid, (soldQtyMap.get(pid) ?? 0) + (row.unitsSold as number));
      cogsPaise += (row.unitsSold as number) * (productCostMap.get(pid) ?? 0);
    }
  }

  let currentStockUnits = 0;
  let stockValuationPaise = 0;
  for (const bal of stockBalances) {
    currentStockUnits += bal.quantity;
    stockValuationPaise += bal.quantity * (productCostMap.get(bal.productId.toString()) ?? 0);
  }

  const lowStock = allProducts
    .filter((p) => p.stock <= p.lowStockThreshold)
    .map((p) => ({ id: p._id.toString(), name: p.name, sku: p.sku, stock: p.stock, unit: p.unit }));

  const fastMoving = salesByProductRaw.slice(0, 5).map((r) => ({
    name: r._id.name as string,
    unitsSold: r.unitsSold as number,
    revenuePaise: r.revenuePaise as number,
  }));

  const slowMoving = [...salesByProductRaw]
    .reverse()
    .slice(0, 5)
    .map((r) => ({
      name: r._id.name as string,
      unitsSold: r.unitsSold as number,
      revenuePaise: r.revenuePaise as number,
    }));

  const deadStock = allProducts
    .filter((p) => p.stock > 0 && !soldQtyMap.has(p._id.toString()))
    .slice(0, 10)
    .map((p) => ({
      id: p._id.toString(),
      name: p.name,
      sku: p.sku,
      stock: p.stock,
      valuationPaise: p.stock * (p.purchasePricePaise ?? 0),
    }));

  const sAgg = gstSalesAgg[0] ?? {};
  const pAgg = gstPurchaseAgg[0] ?? {};
  const revenuePaise = sAgg.totalSalesPaise ?? 0;
  const taxableSalesPaise = sAgg.taxableSalesPaise ?? 0;
  const expensesPaise = expenseAgg[0]?.expensesPaise ?? 0;
  const grossProfitPaise = taxableSalesPaise - cogsPaise;
  const netProfitPaise = grossProfitPaise - expensesPaise;
  const cashInflowPaise = paymentsAgg[0]?.inflowPaise ?? 0;
  const cashOutflowPaise = (purchasePaidAgg[0]?.outflowPaise ?? 0) + expensesPaise;

  return {
    sales: {
      daily: dailySalesRaw.map((r) => ({ label: r._id, salesPaise: r.salesPaise, count: r.count })),
      monthly: monthlySalesRaw.map((r) => ({ label: r._id, salesPaise: r.salesPaise, count: r.count })),
      annual: annualSalesRaw.map((r) => ({ label: r._id, salesPaise: r.salesPaise, count: r.count })),
      byBranch: salesByBranchRaw.map((r) => ({
        key: r._id?.toString() ?? 'unknown',
        label: branchMap.get(r._id?.toString() ?? '') ?? 'Main Branch',
        salesPaise: r.salesPaise as number,
        count: r.count as number,
      })),
      byCashier: salesByCashierRaw.map((r) => ({
        key: r._id?.toString() ?? 'system',
        label: userMap.get(r._id?.toString() ?? '') ?? 'POS User',
        salesPaise: r.salesPaise as number,
        count: r.count as number,
      })),
      byProduct: salesByProductRaw.slice(0, 15).map((r) => ({
        key: r._id.name as string,
        name: r._id.name as string,
        unitsSold: r.unitsSold as number,
        revenuePaise: r.revenuePaise as number,
      })),
      byCustomer: salesByCustomerRaw.map((r) => ({
        key: r._id as string,
        name: r._id as string,
        salesPaise: r.salesPaise as number,
        count: r.count as number,
      })),
    },
    finance: {
      revenuePaise,
      cogsPaise,
      expensesPaise,
      grossProfitPaise,
      netProfitPaise,
      outstandingReceivablesPaise: sAgg.receivablesPaise ?? 0,
      outstandingPayablesPaise: pAgg.payablesPaise ?? 0,
      cashInflowPaise,
      cashOutflowPaise,
      netCashFlowPaise: cashInflowPaise - cashOutflowPaise,
    },
    inventory: {
      currentStockUnits,
      stockValuationPaise,
      lowStockCount: lowStock.length,
      lowStock,
      fastMoving,
      slowMoving,
      deadStock,
      expiryReport: expiryBatches.map((b) => ({
        id: b._id.toString(),
        productName: b.productId?.name ?? '',
        sku: b.productId?.sku ?? '',
        batchNumber: b.batchNumber,
        quantity: b.quantity,
        expiryDate: b.expiryDate!.toISOString(),
        isExpired: b.expiryDate!.getTime() < Date.now(),
      })),
    },
    gst: {
      disclaimer: 'GST Return Preparation Summary — Internal Reconciliation (Not Filed)',
      taxableSalesPaise,
      cgstPaise: sAgg.cgstPaise ?? 0,
      sgstPaise: sAgg.sgstPaise ?? 0,
      igstPaise: sAgg.igstPaise ?? 0,
      cessPaise: sAgg.cessPaise ?? 0,
      totalOutputGstPaise: sAgg.totalGstPaise ?? 0,
      purchaseTaxablePaise: pAgg.taxablePaise ?? 0,
      purchaseCgstPaise: pAgg.cgstPaise ?? 0,
      purchaseSgstPaise: pAgg.sgstPaise ?? 0,
      purchaseIgstPaise: pAgg.igstPaise ?? 0,
      totalInputGstPaise: pAgg.totalGstPaise ?? 0,
      netGstPayablePaise: (sAgg.totalGstPaise ?? 0) - (pAgg.totalGstPaise ?? 0),
      hsnSummary: hsnSummaryRaw.map((h) => ({
        hsn: h._id.hsn as string,
        gstRate: h._id.gstRate as number,
        qty: h.qty as number,
        taxablePaise: h.taxablePaise as number,
        cgstPaise: h.cgstPaise as number,
        sgstPaise: h.sgstPaise as number,
        igstPaise: h.igstPaise as number,
      })),
    },
  };
}

export async function drillDownAnalytics(params: {
  businessId: string;
  dimension: 'branch' | 'cashier' | 'product' | 'customer';
  key: string;
}) {
  const query: Record<string, unknown> = {
    businessId: new mongoose.Types.ObjectId(params.businessId),
    status: { $in: ['Paid', 'Pending', 'Overdue'] },
  };

  if (params.dimension === 'branch' && mongoose.isValidObjectId(params.key)) {
    query.branchId = new mongoose.Types.ObjectId(params.key);
  } else if (params.dimension === 'cashier' && mongoose.isValidObjectId(params.key)) {
    query.createdBy = new mongoose.Types.ObjectId(params.key);
  } else if (params.dimension === 'product') {
    query['items.name'] = params.key;
  } else if (params.dimension === 'customer') {
    query.customerName = params.key;
  }

  const docs = await Invoice.find(query).sort({ issuedAt: -1 }).limit(50).lean();
  return docs.map((inv) => ({
    id: inv._id.toString(),
    invoiceNo: inv.invoiceNo,
    customerName: inv.customerName,
    issuedAt: inv.issuedAt.toISOString(),
    totalPaise: inv.totalPaise,
    gstPaise: inv.gstPaise,
    status: inv.status,
  }));
}
