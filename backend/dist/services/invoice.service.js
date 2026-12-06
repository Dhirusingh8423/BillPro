import mongoose from 'mongoose';
import { Business } from '../models/Business.js';
import { Customer } from '../models/Customer.js';
import { Invoice } from '../models/Invoice.js';
import { InvoiceSequence } from '../models/InvoiceSequence.js';
import { PartyLedgerEntry } from '../models/PartyLedgerEntry.js';
import { Payment } from '../models/Payment.js';
import { Product } from '../models/Product.js';
import { StockBalance } from '../models/StockBalance.js';
import { StockMovement } from '../models/StockMovement.js';
import { AppError, BadRequestError, NotFoundError } from '../utils/errors.js';
import { recordAuditLog } from './audit.service.js';
import { calculateGstLine, getIndianFinancialYearCode, isInterStateSupply, } from './gst.service.js';
import { ensureDefaultWarehouse } from './inventory.service.js';
const TYPE_PREFIX_MAP = {
    tax_invoice: '',
    bill_of_supply: 'BOS',
    proforma: 'PI',
    export_invoice: 'EXP',
    credit_note: 'CN',
    debit_note: 'DN',
};
async function generateFinancialYearInvoiceNo(businessId, invoiceType, businessPrefix, fyStartMonth) {
    const financialYear = getIndianFinancialYearCode(new Date(), fyStartMonth);
    const seqDoc = await InvoiceSequence.findOneAndUpdate({ businessId, financialYear, invoiceType }, { $inc: { lastSeq: 1 } }, { upsert: true, new: true });
    const typePrefix = TYPE_PREFIX_MAP[invoiceType] || businessPrefix;
    const invoiceNo = `${typePrefix}/${financialYear}/${String(seqDoc.lastSeq).padStart(4, '0')}`;
    return { invoiceNo, financialYear };
}
export async function createGstInvoice(params) {
    const { businessId, userId, input } = params;
    const business = await Business.findById(businessId).lean();
    if (!business)
        throw new NotFoundError('Business not found');
    const warehouse = await ensureDefaultWarehouse(businessId);
    const customerDoc = input.customerId
        ? await Customer.findOne({ _id: input.customerId, businessId, isActive: true })
        : null;
    const supplierStateCode = business.stateCode || (business.gstin ? business.gstin.slice(0, 2) : '27');
    const interState = isInterStateSupply({
        supplierStateCode,
        placeOfSupplyCode: input.placeOfSupplyCode,
        invoiceType: input.invoiceType,
    });
    let linkedNo;
    if (input.linkedInvoiceId) {
        const linked = await Invoice.findOne({ _id: input.linkedInvoiceId, businessId }).lean();
        if (!linked)
            throw new NotFoundError('Linked invoice not found');
        linkedNo = linked.invoiceNo;
    }
    let subtotalPaise = 0;
    let discountPaise = 0;
    let taxablePaise = 0;
    let cgstPaise = 0;
    let sgstPaise = 0;
    let igstPaise = 0;
    let cessPaise = 0;
    const computedItems = input.items.map((item) => {
        const calc = calculateGstLine({
            unitPricePaise: item.unitPricePaise,
            qty: item.qty,
            discountPercent: item.discountPercent,
            gstRate: item.gstRate,
            cessRate: item.cessRate,
            gstCategory: item.gstCategory,
            taxInclusive: item.taxInclusive,
            isInterState: interState,
            invoiceType: input.invoiceType,
            compositionScheme: business.compositionScheme,
        });
        subtotalPaise += calc.grossPaise;
        discountPaise += calc.discountPaise;
        taxablePaise += calc.taxablePaise;
        cgstPaise += calc.cgstPaise;
        sgstPaise += calc.sgstPaise;
        igstPaise += calc.igstPaise;
        cessPaise += calc.cessPaise;
        return {
            productId: item.productId ? new mongoose.Types.ObjectId(item.productId) : null,
            name: item.name,
            category: item.category,
            hsn: item.hsn,
            qty: item.qty,
            unitPricePaise: item.unitPricePaise,
            discountPaise: calc.discountPaise,
            taxablePaise: calc.taxablePaise,
            gstRate: calc.effectiveGstRate,
            cessRate: item.cessRate,
            taxInclusive: item.taxInclusive,
            cgstPaise: calc.cgstPaise,
            sgstPaise: calc.sgstPaise,
            igstPaise: calc.igstPaise,
            cessPaise: calc.cessPaise,
            lineTotalPaise: calc.lineTotalPaise,
        };
    });
    const gstPaise = cgstPaise + sgstPaise + igstPaise + cessPaise;
    const rawTotal = taxablePaise + gstPaise;
    const roundOffPaise = input.applyRoundOff ? Math.round(rawTotal / 100) * 100 - rawTotal : 0;
    const totalPaise = rawTotal + roundOffPaise;
    const paidPaise = input.invoiceType === 'proforma' ? 0 : Math.min(input.paidPaise, totalPaise);
    const balanceDuePaise = Math.max(0, totalPaise - paidPaise);
    const status = input.invoiceType === 'proforma'
        ? 'Draft'
        : balanceDuePaise === 0
            ? 'Paid'
            : 'Pending';
    const { invoiceNo, financialYear } = await generateFinancialYearInvoiceNo(businessId, input.invoiceType, business.invoiceSettings?.prefix || 'BP', business.financialYearStartMonth || 4);
    const issuedAt = new Date();
    const dueAt = new Date(issuedAt.getTime() + input.dueDays * 86400000);
    const invoice = await Invoice.create({
        businessId,
        branchId: warehouse.branchId,
        warehouseId: warehouse._id,
        customerId: customerDoc?._id ?? null,
        customerName: customerDoc?.name ?? input.customerName ?? 'Walk-in Customer',
        customerPhone: customerDoc?.phone,
        customerGstin: customerDoc?.gstin ?? (input.customerGstin || undefined),
        invoiceType: input.invoiceType,
        financialYear,
        placeOfSupplyCode: input.placeOfSupplyCode,
        reverseCharge: input.reverseCharge,
        linkedInvoiceId: input.linkedInvoiceId ? new mongoose.Types.ObjectId(input.linkedInvoiceId) : null,
        linkedInvoiceNo: linkedNo,
        invoiceNo,
        issuedAt,
        dueAt,
        isInterState: interState,
        paymentMode: paidPaise > 0 ? input.paymentMode : 'Credit',
        payments: paidPaise > 0 ? [{ mode: input.paymentMode, amountPaise: paidPaise }] : [],
        subtotalPaise,
        discountPaise,
        taxablePaise,
        cgstPaise,
        sgstPaise,
        igstPaise,
        cessPaise,
        gstPaise,
        roundOffPaise,
        totalPaise,
        paidPaise,
        balanceDuePaise,
        status,
        items: computedItems,
        createdBy: userId,
    });
    if (paidPaise > 0 && input.invoiceType !== 'proforma') {
        await Payment.create({
            businessId,
            branchId: warehouse.branchId,
            invoiceId: invoice._id,
            invoiceNo,
            customerName: invoice.customerName,
            amountPaise: paidPaise,
            mode: input.paymentMode,
            status: 'Settled',
            paidAt: issuedAt,
        });
    }
    if (customerDoc && input.invoiceType !== 'proforma') {
        if (input.invoiceType === 'credit_note') {
            customerDoc.outstandingPaise -= totalPaise;
            await customerDoc.save();
            await PartyLedgerEntry.create({
                businessId,
                partyType: 'customer',
                partyId: customerDoc._id,
                entryType: 'adjustment',
                referenceNo: invoiceNo,
                debitPaise: 0,
                creditPaise: totalPaise,
                balanceAfterPaise: customerDoc.outstandingPaise,
                note: `Credit Note ${invoiceNo}`,
                entryDate: issuedAt,
            });
        }
        else {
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
                note: `${input.invoiceType} ${invoiceNo}`,
                entryDate: issuedAt,
            });
        }
    }
    await recordAuditLog({
        userId,
        businessId,
        action: `invoice.${input.invoiceType}_created`,
        resourceType: 'Invoice',
        resourceId: invoice._id.toString(),
        metadata: { invoiceNo, totalPaise, financialYear },
    });
    return invoice;
}
export async function cancelInvoice(businessId, invoiceId, userId, reason) {
    const invoice = await Invoice.findOne({ _id: invoiceId, businessId });
    if (!invoice)
        throw new NotFoundError('Invoice not found');
    if (invoice.status === 'Cancelled') {
        throw new BadRequestError('Invoice is already cancelled');
    }
    // Reverse stock if items were linked to inventory products and invoice wasn't a Draft/Proforma
    if (invoice.status !== 'Draft' && invoice.invoiceType !== 'proforma' && invoice.warehouseId) {
        for (const item of invoice.items) {
            if (!item.productId)
                continue;
            const updatedBal = await StockBalance.findOneAndUpdate({
                businessId,
                productId: item.productId,
                warehouseId: invoice.warehouseId,
            }, { $inc: { quantity: item.qty }, $setOnInsert: { branchId: invoice.branchId } }, { upsert: true, new: true });
            await StockMovement.create({
                businessId,
                productId: item.productId,
                branchId: invoice.branchId,
                warehouseId: invoice.warehouseId,
                type: 'stock_in',
                quantityDelta: item.qty,
                balanceAfter: updatedBal.quantity,
                unitCostPaise: item.unitPricePaise,
                totalValuePaise: item.qty * item.unitPricePaise,
                reference: invoice.invoiceNo,
                note: `Reversal on cancellation: ${reason}`,
                createdBy: userId,
            });
            const agg = await StockBalance.aggregate([
                {
                    $match: {
                        businessId: new mongoose.Types.ObjectId(businessId),
                        productId: item.productId,
                    },
                },
                { $group: { _id: null, total: { $sum: '$quantity' } } },
            ]);
            await Product.updateOne({ _id: item.productId }, { $set: { stock: agg[0]?.total ?? 0 } });
        }
    }
    // Reverse customer receivable balance if unpaid portion existed
    if (invoice.customerId && invoice.balanceDuePaise > 0) {
        const cust = await Customer.findOneAndUpdate({ _id: invoice.customerId, businessId }, { $inc: { outstandingPaise: -invoice.balanceDuePaise } }, { new: true });
        if (cust) {
            await PartyLedgerEntry.create({
                businessId,
                partyType: 'customer',
                partyId: cust._id,
                entryType: 'adjustment',
                referenceNo: invoice.invoiceNo,
                debitPaise: 0,
                creditPaise: invoice.balanceDuePaise,
                balanceAfterPaise: cust.outstandingPaise,
                note: `Cancelled ${invoice.invoiceNo}: ${reason}`,
                entryDate: new Date(),
            });
        }
    }
    invoice.status = 'Cancelled';
    invoice.cancellationReason = reason;
    invoice.cancelledAt = new Date();
    await invoice.save();
    await recordAuditLog({
        userId,
        businessId,
        action: 'invoice.cancelled',
        resourceType: 'Invoice',
        resourceId: invoice._id.toString(),
        metadata: { invoiceNo: invoice.invoiceNo, reason },
    });
    return invoice;
}
export async function createReturnCreditNote(businessId, invoiceId, userId, input) {
    const original = await Invoice.findOne({ _id: invoiceId, businessId });
    if (!original)
        throw new NotFoundError('Original invoice not found');
    if (original.status === 'Cancelled' || original.status === 'Draft') {
        throw new AppError('Cannot issue a credit note for a cancelled or draft invoice', 400, 'INVALID_RETURN');
    }
    const returnItems = [];
    for (const ret of input.items) {
        const origItem = original.items.find((i) => i.name === ret.name);
        if (!origItem)
            throw new BadRequestError(`Item '${ret.name}' not found on original invoice`);
        if (ret.qty > origItem.qty) {
            throw new BadRequestError(`Return qty for '${ret.name}' exceeds billed qty (${origItem.qty})`);
        }
        returnItems.push({
            productId: origItem.productId?.toString() ?? null,
            name: origItem.name,
            category: origItem.category,
            hsn: origItem.hsn ?? '9999',
            qty: ret.qty,
            unitPricePaise: origItem.unitPricePaise,
            discountPercent: 0,
            gstRate: origItem.gstRate,
            cessRate: origItem.cessRate ?? 0,
            gstCategory: 'taxable',
            taxInclusive: origItem.taxInclusive,
        });
        // Restore returned stock to warehouse
        if (origItem.productId && original.warehouseId) {
            const updatedBal = await StockBalance.findOneAndUpdate({
                businessId,
                productId: origItem.productId,
                warehouseId: original.warehouseId,
            }, { $inc: { quantity: ret.qty }, $setOnInsert: { branchId: original.branchId } }, { upsert: true, new: true });
            await StockMovement.create({
                businessId,
                productId: origItem.productId,
                branchId: original.branchId,
                warehouseId: original.warehouseId,
                type: 'stock_in',
                quantityDelta: ret.qty,
                balanceAfter: updatedBal.quantity,
                unitCostPaise: origItem.unitPricePaise,
                totalValuePaise: ret.qty * origItem.unitPricePaise,
                reference: original.invoiceNo,
                note: `Sales Return (${input.reason})`,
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
        }
    }
    return createGstInvoice({
        businessId,
        userId,
        input: {
            invoiceType: 'credit_note',
            customerId: original.customerId?.toString() ?? null,
            customerName: original.customerName,
            customerGstin: original.customerGstin,
            placeOfSupplyCode: original.placeOfSupplyCode,
            reverseCharge: original.reverseCharge,
            linkedInvoiceId: original._id.toString(),
            dueDays: 0,
            applyRoundOff: true,
            paidPaise: 0,
            paymentMode: 'Bank Transfer',
            items: returnItems,
        },
    });
}
export async function recordInvoicePayment(businessId, invoiceId, userId, input) {
    const invoice = await Invoice.findOne({ _id: invoiceId, businessId });
    if (!invoice)
        throw new NotFoundError('Invoice not found');
    if (invoice.status === 'Cancelled' || invoice.status === 'Draft') {
        throw new BadRequestError('Cannot record payment on a cancelled or draft invoice');
    }
    if (invoice.balanceDuePaise <= 0) {
        throw new BadRequestError('Invoice is already fully paid');
    }
    const applied = Math.min(input.amountPaise, invoice.balanceDuePaise);
    invoice.paidPaise += applied;
    invoice.balanceDuePaise -= applied;
    invoice.payments.push({ mode: input.mode, amountPaise: applied, reference: input.reference });
    if (invoice.balanceDuePaise === 0) {
        invoice.status = 'Paid';
    }
    await invoice.save();
    await Payment.create({
        businessId,
        branchId: invoice.branchId,
        invoiceId: invoice._id,
        invoiceNo: invoice.invoiceNo,
        customerName: invoice.customerName,
        amountPaise: applied,
        mode: input.mode,
        status: 'Settled',
        paidAt: new Date(),
    });
    if (invoice.customerId) {
        const cust = await Customer.findOneAndUpdate({ _id: invoice.customerId, businessId }, { $inc: { outstandingPaise: -applied } }, { new: true });
        if (cust) {
            await PartyLedgerEntry.create({
                businessId,
                partyType: 'customer',
                partyId: cust._id,
                entryType: 'payment_received',
                referenceNo: invoice.invoiceNo,
                debitPaise: 0,
                creditPaise: applied,
                balanceAfterPaise: cust.outstandingPaise,
                note: `Payment against ${invoice.invoiceNo} (${input.mode})`,
                entryDate: new Date(),
            });
        }
    }
    await recordAuditLog({
        userId,
        businessId,
        action: 'invoice.payment_recorded',
        resourceType: 'Invoice',
        resourceId: invoice._id.toString(),
        metadata: { invoiceNo: invoice.invoiceNo, applied, mode: input.mode },
    });
    return invoice;
}
