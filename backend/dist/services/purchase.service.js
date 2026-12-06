import mongoose from 'mongoose';
import { Business } from '../models/Business.js';
import { InvoiceSequence } from '../models/InvoiceSequence.js';
import { PartyLedgerEntry } from '../models/PartyLedgerEntry.js';
import { Product } from '../models/Product.js';
import { Purchase } from '../models/Purchase.js';
import { StockBalance } from '../models/StockBalance.js';
import { StockMovement } from '../models/StockMovement.js';
import { Supplier } from '../models/Supplier.js';
import { Warehouse } from '../models/Warehouse.js';
import { AppError, BadRequestError, ConflictError, NotFoundError } from '../utils/errors.js';
import { recordAuditLog } from './audit.service.js';
import { getIndianFinancialYearCode } from './gst.service.js';
import { ensureDefaultWarehouse } from './inventory.service.js';
const PURCHASE_PREFIX = {
    purchase_order: 'PO',
    purchase_bill: 'PB',
    grn: 'GRN',
    purchase_return: 'PR',
};
async function nextPurchaseNo(businessId, purchaseType, fyStartMonth) {
    const fy = getIndianFinancialYearCode(new Date(), fyStartMonth);
    const seq = await InvoiceSequence.findOneAndUpdate({ businessId, financialYear: fy, invoiceType: purchaseType }, { $inc: { lastSeq: 1 } }, { upsert: true, new: true });
    return `${PURCHASE_PREFIX[purchaseType]}/${fy}/${String(seq.lastSeq).padStart(4, '0')}`;
}
async function applyGoodsReceiptInventory(params) {
    for (const item of params.items) {
        const goodQty = Math.max(0, item.qty - item.damagedQty);
        if (goodQty <= 0)
            continue;
        const prod = await Product.findOne({ _id: item.productId, businessId: params.businessId });
        if (!prod)
            continue;
        // Weighted average cost update in integer paise
        const oldQty = Math.max(0, prod.stock);
        const oldCost = prod.purchasePricePaise ?? 0;
        const effectiveUnitCost = item.qty > 0 ? Math.round(item.taxablePaise / item.qty) : item.unitCostPaise;
        const newTotalQty = oldQty + goodQty;
        const newAvgCost = newTotalQty > 0
            ? Math.round((oldQty * oldCost + goodQty * effectiveUnitCost) / newTotalQty)
            : effectiveUnitCost;
        const updatedBal = await StockBalance.findOneAndUpdate({
            businessId: params.businessId,
            productId: prod._id,
            warehouseId: params.warehouseId,
        }, { $inc: { quantity: goodQty }, $setOnInsert: { branchId: params.branchId } }, { upsert: true, new: true });
        await StockMovement.create({
            businessId: params.businessId,
            productId: prod._id,
            branchId: params.branchId,
            warehouseId: params.warehouseId,
            type: 'stock_in',
            quantityDelta: goodQty,
            balanceAfter: updatedBal.quantity,
            unitCostPaise: effectiveUnitCost,
            totalValuePaise: goodQty * effectiveUnitCost,
            reference: params.purchaseNo,
            note: item.damagedQty > 0
                ? `GRN ${params.purchaseNo} (${item.damagedQty} damaged excluded)`
                : `GRN ${params.purchaseNo}`,
            createdBy: params.userId,
        });
        const agg = await StockBalance.aggregate([
            {
                $match: {
                    businessId: new mongoose.Types.ObjectId(params.businessId),
                    productId: prod._id,
                },
            },
            { $group: { _id: null, total: { $sum: '$quantity' } } },
        ]);
        prod.stock = agg[0]?.total ?? 0;
        prod.purchasePricePaise = newAvgCost;
        prod.costPaise = newAvgCost;
        await prod.save();
    }
}
export async function createPurchase(params) {
    const { businessId, userId, input } = params;
    const business = await Business.findById(businessId).lean();
    if (!business)
        throw new NotFoundError('Business not found');
    const supplier = await Supplier.findOne({ _id: input.supplierId, businessId, isActive: true });
    if (!supplier)
        throw new NotFoundError('Supplier not found');
    const defaultWh = await ensureDefaultWarehouse(businessId);
    const warehouse = input.warehouseId
        ? await Warehouse.findOne({ _id: input.warehouseId, businessId, isActive: true })
        : defaultWh;
    if (!warehouse)
        throw new NotFoundError('Warehouse not found');
    const bizState = business.stateCode || (business.gstin ? business.gstin.slice(0, 2) : '27');
    const supState = supplier.gstin ? supplier.gstin.slice(0, 2) : bizState;
    const isInterState = bizState !== supState;
    const prodDocs = await Product.find({
        _id: { $in: input.items.map((i) => i.productId) },
        businessId,
        isActive: true,
    }).lean();
    const prodMap = new Map(prodDocs.map((p) => [p._id.toString(), p]));
    let subtotalPaise = 0;
    let discountPaise = 0;
    let taxablePaise = 0;
    let cgstPaise = 0;
    let sgstPaise = 0;
    let igstPaise = 0;
    const computedItems = input.items.map((line) => {
        const prod = prodMap.get(line.productId);
        if (!prod)
            throw new NotFoundError(`Product ${line.productId} not found`);
        if (line.damagedQty > line.qty) {
            throw new BadRequestError(`Damaged qty cannot exceed purchased qty for ${prod.name}`);
        }
        const gross = line.unitCostPaise * line.qty;
        const disc = Math.round((gross * input.discountPercent) / 100);
        const taxable = Math.max(0, gross - disc);
        const gst = Math.round((taxable * line.gstRate) / 100);
        const lineCgst = isInterState ? 0 : Math.floor(gst / 2);
        const lineSgst = isInterState ? 0 : gst - lineCgst;
        const lineIgst = isInterState ? gst : 0;
        subtotalPaise += gross;
        discountPaise += disc;
        taxablePaise += taxable;
        cgstPaise += lineCgst;
        sgstPaise += lineSgst;
        igstPaise += lineIgst;
        return {
            productId: prod._id,
            sku: prod.sku,
            name: prod.name,
            hsn: prod.hsn,
            qty: line.qty,
            damagedQty: line.damagedQty,
            unitCostPaise: line.unitCostPaise,
            discountPaise: disc,
            taxablePaise: taxable,
            gstRate: line.gstRate,
            cgstPaise: lineCgst,
            sgstPaise: lineSgst,
            igstPaise: lineIgst,
            lineTotalPaise: taxable + gst,
        };
    });
    const gstPaise = cgstPaise + sgstPaise + igstPaise;
    const totalPaise = taxablePaise + gstPaise;
    const shouldReceive = input.purchaseType !== 'purchase_order' && input.confirmGoodsReceipt;
    const paidPaise = shouldReceive ? Math.min(input.paidPaise, totalPaise) : 0;
    const balanceDuePaise = shouldReceive ? Math.max(0, totalPaise - paidPaise) : totalPaise;
    const status = !shouldReceive
        ? 'Ordered'
        : balanceDuePaise === 0
            ? 'Paid'
            : paidPaise > 0
                ? 'Partial'
                : 'Received';
    const purchaseNo = await nextPurchaseNo(businessId, input.purchaseType, business.financialYearStartMonth || 4);
    const issuedAt = new Date();
    const dueAt = new Date(issuedAt.getTime() + input.dueDays * 86400000);
    const purchase = await Purchase.create({
        businessId,
        branchId: warehouse.branchId,
        warehouseId: warehouse._id,
        supplierId: supplier._id,
        supplierName: supplier.name,
        supplierGstin: supplier.gstin,
        purchaseType: input.purchaseType,
        purchaseNo,
        supplierInvoiceNo: input.supplierInvoiceNo,
        goodsReceiptConfirmed: shouldReceive,
        grnConfirmedAt: shouldReceive ? issuedAt : null,
        issuedAt,
        dueAt,
        isInterState,
        discountPercent: input.discountPercent,
        subtotalPaise,
        discountPaise,
        taxablePaise,
        cgstPaise,
        sgstPaise,
        igstPaise,
        gstPaise,
        totalPaise,
        paidPaise,
        balanceDuePaise,
        payments: paidPaise > 0
            ? [{ mode: input.paymentMode, amountPaise: paidPaise, paidAt: issuedAt }]
            : [],
        status,
        items: computedItems,
        notes: input.notes,
        createdBy: userId,
    });
    if (shouldReceive) {
        await applyGoodsReceiptInventory({
            businessId,
            userId,
            purchaseNo,
            branchId: warehouse.branchId,
            warehouseId: warehouse._id,
            items: computedItems,
        });
        supplier.totalPurchasedPaise += totalPaise;
        supplier.ordersCount += 1;
        supplier.outstandingPayablePaise += balanceDuePaise;
        await supplier.save();
        await PartyLedgerEntry.create({
            businessId,
            partyType: 'supplier',
            partyId: supplier._id,
            entryType: 'purchase_bill',
            referenceNo: purchaseNo,
            debitPaise: 0,
            creditPaise: totalPaise,
            balanceAfterPaise: supplier.outstandingPayablePaise + paidPaise,
            note: `Purchase ${purchaseNo}`,
            entryDate: issuedAt,
        });
        if (paidPaise > 0) {
            await PartyLedgerEntry.create({
                businessId,
                partyType: 'supplier',
                partyId: supplier._id,
                entryType: 'payment_made',
                referenceNo: purchaseNo,
                debitPaise: paidPaise,
                creditPaise: 0,
                balanceAfterPaise: supplier.outstandingPayablePaise,
                note: `Payment against ${purchaseNo}`,
                entryDate: issuedAt,
            });
        }
    }
    await recordAuditLog({
        userId,
        businessId,
        action: `purchase.${input.purchaseType}_created`,
        resourceType: 'Purchase',
        resourceId: purchase._id.toString(),
        metadata: { purchaseNo, totalPaise, goodsReceiptConfirmed: shouldReceive },
    });
    return purchase;
}
export async function confirmGoodsReceipt(businessId, purchaseId, userId, input) {
    // Atomic claim prevents duplicate goods receipt under concurrent calls
    const claimed = await Purchase.findOneAndUpdate({ _id: purchaseId, businessId, goodsReceiptConfirmed: false }, {
        $set: {
            goodsReceiptConfirmed: true,
            grnConfirmedAt: new Date(),
            status: 'Received',
            ...(input.supplierInvoiceNo ? { supplierInvoiceNo: input.supplierInvoiceNo } : {}),
        },
    }, { new: true });
    if (!claimed) {
        const exists = await Purchase.findOne({ _id: purchaseId, businessId }).lean();
        if (!exists)
            throw new NotFoundError('Purchase order not found');
        throw new ConflictError('Goods receipt has already been confirmed for this purchase');
    }
    if (input.damagedByProductId) {
        for (const item of claimed.items) {
            const dmg = input.damagedByProductId[item.productId.toString()];
            if (typeof dmg === 'number' && dmg <= item.qty) {
                item.damagedQty = dmg;
            }
        }
        await claimed.save();
    }
    await applyGoodsReceiptInventory({
        businessId,
        userId,
        purchaseNo: claimed.purchaseNo,
        branchId: claimed.branchId,
        warehouseId: claimed.warehouseId,
        items: claimed.items,
    });
    const supplier = await Supplier.findOneAndUpdate({ _id: claimed.supplierId, businessId }, {
        $inc: {
            totalPurchasedPaise: claimed.totalPaise,
            ordersCount: 1,
            outstandingPayablePaise: claimed.balanceDuePaise,
        },
    }, { new: true });
    if (supplier) {
        await PartyLedgerEntry.create({
            businessId,
            partyType: 'supplier',
            partyId: supplier._id,
            entryType: 'purchase_bill',
            referenceNo: claimed.purchaseNo,
            debitPaise: 0,
            creditPaise: claimed.totalPaise,
            balanceAfterPaise: supplier.outstandingPayablePaise,
            note: `Confirmed GRN ${claimed.purchaseNo}`,
            entryDate: new Date(),
        });
    }
    return claimed;
}
export async function createPurchaseReturn(businessId, purchaseId, userId, input) {
    const original = await Purchase.findOne({ _id: purchaseId, businessId });
    if (!original)
        throw new NotFoundError('Original purchase not found');
    if (!original.goodsReceiptConfirmed) {
        throw new AppError('Cannot return goods before goods receipt is confirmed', 400, 'INVALID_RETURN');
    }
    const business = await Business.findById(businessId).lean();
    const returnNo = await nextPurchaseNo(businessId, 'purchase_return', business?.financialYearStartMonth || 4);
    let taxablePaise = 0;
    let cgstPaise = 0;
    let sgstPaise = 0;
    let igstPaise = 0;
    const returnItems = [];
    for (const ret of input.items) {
        const origItem = original.items.find((i) => i.productId.toString() === ret.productId);
        if (!origItem)
            throw new BadRequestError('Item not found on original purchase');
        if (ret.qty > origItem.qty) {
            throw new BadRequestError(`Return qty exceeds purchased qty for ${origItem.name}`);
        }
        const updatedBal = await StockBalance.findOneAndUpdate({
            businessId,
            productId: origItem.productId,
            warehouseId: original.warehouseId,
            quantity: { $gte: ret.qty },
        }, { $inc: { quantity: -ret.qty } }, { new: true });
        if (!updatedBal) {
            throw new AppError(`Insufficient stock to return ${origItem.name}`, 400, 'INSUFFICIENT_STOCK');
        }
        await StockMovement.create({
            businessId,
            productId: origItem.productId,
            branchId: original.branchId,
            warehouseId: original.warehouseId,
            type: 'stock_out',
            quantityDelta: -ret.qty,
            balanceAfter: updatedBal.quantity,
            unitCostPaise: origItem.unitCostPaise,
            totalValuePaise: -ret.qty * origItem.unitCostPaise,
            reference: returnNo,
            note: `Purchase Return (${input.reason})`,
            createdBy: userId,
        });
        const agg = await StockBalance.aggregate([
            {
                $match: {
                    businessId: new mongoose.Types.ObjectId(businessId),
                    productId: origItem.productId,
                },
            },
            { $group: { _id: null, total: { $sum: '$quantity' } } },
        ]);
        await Product.updateOne({ _id: origItem.productId }, { $set: { stock: agg[0]?.total ?? 0 } });
        const taxable = origItem.unitCostPaise * ret.qty;
        const gst = Math.round((taxable * origItem.gstRate) / 100);
        const lCgst = original.isInterState ? 0 : Math.floor(gst / 2);
        const lSgst = original.isInterState ? 0 : gst - lCgst;
        const lIgst = original.isInterState ? gst : 0;
        taxablePaise += taxable;
        cgstPaise += lCgst;
        sgstPaise += lSgst;
        igstPaise += lIgst;
        returnItems.push({
            productId: origItem.productId,
            sku: origItem.sku,
            name: origItem.name,
            hsn: origItem.hsn,
            qty: ret.qty,
            damagedQty: 0,
            unitCostPaise: origItem.unitCostPaise,
            discountPaise: 0,
            taxablePaise: taxable,
            gstRate: origItem.gstRate,
            cgstPaise: lCgst,
            sgstPaise: lSgst,
            igstPaise: lIgst,
            lineTotalPaise: taxable + gst,
        });
    }
    const gstPaise = cgstPaise + sgstPaise + igstPaise;
    const totalPaise = taxablePaise + gstPaise;
    const retDoc = await Purchase.create({
        businessId,
        branchId: original.branchId,
        warehouseId: original.warehouseId,
        supplierId: original.supplierId,
        supplierName: original.supplierName,
        supplierGstin: original.supplierGstin,
        purchaseType: 'purchase_return',
        purchaseNo: returnNo,
        linkedPurchaseId: original._id,
        linkedPurchaseNo: original.purchaseNo,
        goodsReceiptConfirmed: true,
        issuedAt: new Date(),
        dueAt: new Date(),
        isInterState: original.isInterState,
        discountPercent: 0,
        subtotalPaise: taxablePaise,
        discountPaise: 0,
        taxablePaise,
        cgstPaise,
        sgstPaise,
        igstPaise,
        gstPaise,
        totalPaise,
        paidPaise: 0,
        balanceDuePaise: 0,
        status: 'Returned',
        items: returnItems,
        notes: input.reason,
        createdBy: userId,
    });
    const supplier = await Supplier.findOneAndUpdate({ _id: original.supplierId, businessId }, { $inc: { outstandingPayablePaise: -totalPaise } }, { new: true });
    if (supplier) {
        await PartyLedgerEntry.create({
            businessId,
            partyType: 'supplier',
            partyId: supplier._id,
            entryType: 'adjustment',
            referenceNo: returnNo,
            debitPaise: totalPaise,
            creditPaise: 0,
            balanceAfterPaise: supplier.outstandingPayablePaise,
            note: `Purchase Return ${returnNo} against ${original.purchaseNo}`,
            entryDate: new Date(),
        });
    }
    return retDoc;
}
export async function recordSupplierPayment(businessId, purchaseId, userId, input) {
    const purchase = await Purchase.findOne({ _id: purchaseId, businessId });
    if (!purchase)
        throw new NotFoundError('Purchase not found');
    if (purchase.balanceDuePaise <= 0) {
        throw new BadRequestError('Purchase bill is already settled');
    }
    const applied = Math.min(input.amountPaise, purchase.balanceDuePaise);
    purchase.paidPaise += applied;
    purchase.balanceDuePaise -= applied;
    purchase.payments.push({
        mode: input.mode,
        amountPaise: applied,
        reference: input.reference,
        paidAt: new Date(),
    });
    purchase.status = purchase.balanceDuePaise === 0 ? 'Paid' : 'Partial';
    await purchase.save();
    const supplier = await Supplier.findOneAndUpdate({ _id: purchase.supplierId, businessId }, { $inc: { outstandingPayablePaise: -applied } }, { new: true });
    if (supplier) {
        await PartyLedgerEntry.create({
            businessId,
            partyType: 'supplier',
            partyId: supplier._id,
            entryType: 'payment_made',
            referenceNo: purchase.purchaseNo,
            debitPaise: applied,
            creditPaise: 0,
            balanceAfterPaise: supplier.outstandingPayablePaise,
            note: `Paid against ${purchase.purchaseNo} (${input.mode})`,
            entryDate: new Date(),
        });
    }
    await recordAuditLog({
        userId,
        businessId,
        action: 'purchase.payment_recorded',
        resourceType: 'Purchase',
        resourceId: purchase._id.toString(),
        metadata: { purchaseNo: purchase.purchaseNo, applied, mode: input.mode },
    });
    return purchase;
}
export async function listPurchases(businessId, filters) {
    const query = { businessId };
    if (filters.purchaseType && filters.purchaseType !== 'All') {
        query.purchaseType = filters.purchaseType;
    }
    if (filters.search?.trim()) {
        const rx = { $regex: filters.search.trim(), $options: 'i' };
        query.$or = [{ purchaseNo: rx }, { supplierName: rx }, { supplierInvoiceNo: rx }];
    }
    const docs = await Purchase.find(query).sort({ issuedAt: -1 }).limit(100).lean();
    return docs.map((p) => ({
        id: p._id.toString(),
        purchaseNo: p.purchaseNo,
        purchaseType: p.purchaseType,
        supplierName: p.supplierName,
        supplierInvoiceNo: p.supplierInvoiceNo ?? '',
        goodsReceiptConfirmed: p.goodsReceiptConfirmed,
        issuedAt: p.issuedAt.toISOString(),
        taxablePaise: p.taxablePaise,
        gstPaise: p.gstPaise,
        totalPaise: p.totalPaise,
        paidPaise: p.paidPaise,
        balanceDuePaise: p.balanceDuePaise,
        status: p.status,
        items: p.items.map((i) => ({
            productId: i.productId.toString(),
            name: i.name,
            qty: i.qty,
            damagedQty: i.damagedQty,
            unitCostPaise: i.unitCostPaise,
            lineTotalPaise: i.lineTotalPaise,
        })),
    }));
}
export async function getPurchaseAnalytics(businessId) {
    const businessObjId = new mongoose.Types.ObjectId(businessId);
    const [totalsAgg, bySupplierRaw] = await Promise.all([
        Purchase.aggregate([
            {
                $match: {
                    businessId: businessObjId,
                    purchaseType: { $ne: 'purchase_return' },
                    status: { $ne: 'Cancelled' },
                },
            },
            {
                $group: {
                    _id: null,
                    totalPurchasedPaise: { $sum: '$totalPaise' },
                    totalInputGstPaise: { $sum: '$gstPaise' },
                    totalPayablesPaise: { $sum: '$balanceDuePaise' },
                    count: { $sum: 1 },
                },
            },
        ]),
        Purchase.aggregate([
            {
                $match: {
                    businessId: businessObjId,
                    purchaseType: { $ne: 'purchase_return' },
                    status: { $ne: 'Cancelled' },
                },
            },
            {
                $group: {
                    _id: '$supplierId',
                    supplierName: { $first: '$supplierName' },
                    totalPaise: { $sum: '$totalPaise' },
                    payablePaise: { $sum: '$balanceDuePaise' },
                    ordersCount: { $sum: 1 },
                },
            },
            { $sort: { totalPaise: -1 } },
            { $limit: 10 },
        ]),
    ]);
    return {
        summary: {
            totalPurchasedPaise: totalsAgg[0]?.totalPurchasedPaise ?? 0,
            totalInputGstPaise: totalsAgg[0]?.totalInputGstPaise ?? 0,
            totalPayablesPaise: totalsAgg[0]?.totalPayablesPaise ?? 0,
            ordersCount: totalsAgg[0]?.count ?? 0,
        },
        supplierBreakdown: bySupplierRaw.map((s) => ({
            supplierId: s._id.toString(),
            supplierName: s.supplierName,
            totalPaise: s.totalPaise,
            payablePaise: s.payablePaise,
            ordersCount: s.ordersCount,
        })),
    };
}
