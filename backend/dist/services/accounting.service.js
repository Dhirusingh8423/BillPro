import mongoose from 'mongoose';
import { Account } from '../models/Account.js';
import { Business } from '../models/Business.js';
import { FinancialPeriodLock } from '../models/FinancialPeriodLock.js';
import { Invoice } from '../models/Invoice.js';
import { InvoiceSequence } from '../models/InvoiceSequence.js';
import { JournalEntry } from '../models/JournalEntry.js';
import { Purchase } from '../models/Purchase.js';
import { StockBalance } from '../models/StockBalance.js';
import { AppError, BadRequestError, ConflictError, NotFoundError } from '../utils/errors.js';
import { recordAuditLog } from './audit.service.js';
import { getIndianFinancialYearCode } from './gst.service.js';
const SYSTEM_ACCOUNTS = [
    { code: '1010', name: 'Cash in Hand', type: 'asset', subType: 'cash' },
    { code: '1020', name: 'Primary Bank Account', type: 'asset', subType: 'bank' },
    { code: '1100', name: 'Accounts Receivable', type: 'asset', subType: 'receivable' },
    { code: '1200', name: 'Inventory Asset', type: 'asset', subType: 'inventory' },
    { code: '2010', name: 'Accounts Payable', type: 'liability', subType: 'payable' },
    { code: '2100', name: 'Output GST Payable', type: 'liability', subType: 'tax' },
    { code: '2110', name: 'Input GST Credit', type: 'asset', subType: 'tax' },
    { code: '3000', name: 'Owner Capital / Equity', type: 'equity', subType: 'general' },
    { code: '4000', name: 'Sales Revenue', type: 'income', subType: 'general' },
    { code: '4100', name: 'Other Business Income', type: 'income', subType: 'general' },
    { code: '5000', name: 'Purchases & COGS', type: 'expense', subType: 'general' },
    { code: '5100', name: 'Operating Expenses', type: 'expense', subType: 'general' },
];
export async function ensureChartOfAccounts(businessId) {
    const count = await Account.countDocuments({ businessId });
    if (count === 0) {
        await Account.insertMany(SYSTEM_ACCOUNTS.map((a) => ({
            businessId,
            ...a,
            isSystem: true,
        })));
    }
}
async function assertPeriodUnlocked(businessId, entryDate) {
    const lock = await FinancialPeriodLock.findOne({ businessId }).lean();
    if (lock && entryDate.getTime() <= lock.lockedThroughDate.getTime()) {
        throw new AppError(`Financial period is locked through ${lock.lockedThroughDate.toISOString().slice(0, 10)}`, 403, 'PERIOD_LOCKED');
    }
}
async function nextJournalNo(businessId) {
    const business = await Business.findById(businessId).lean();
    const fy = getIndianFinancialYearCode(new Date(), business?.financialYearStartMonth || 4);
    const seq = await InvoiceSequence.findOneAndUpdate({ businessId, financialYear: fy, invoiceType: 'journal_entry' }, { $inc: { lastSeq: 1 } }, { upsert: true, new: true });
    return `JE/${fy}/${String(seq.lastSeq).padStart(4, '0')}`;
}
export async function listAccounts(businessId) {
    await ensureChartOfAccounts(businessId);
    const accounts = await Account.find({ businessId, isActive: true }).sort({ code: 1 }).lean();
    // Compute current ledger balances per account from all immutable entries (posted + reversed, whose mirrored reversal nets them to 0)
    const agg = await JournalEntry.aggregate([
        {
            $match: {
                businessId: new mongoose.Types.ObjectId(businessId),
                status: { $in: ['posted', 'reversed'] },
            },
        },
        { $unwind: '$lines' },
        {
            $group: {
                _id: '$lines.accountId',
                debitPaise: { $sum: '$lines.debitPaise' },
                creditPaise: { $sum: '$lines.creditPaise' },
            },
        },
    ]);
    const balMap = new Map(agg.map((r) => [r._id.toString(), r]));
    return accounts.map((a) => {
        const totals = balMap.get(a._id.toString());
        const debitPaise = totals?.debitPaise ?? 0;
        const creditPaise = totals?.creditPaise ?? 0;
        const isDebitNormal = a.type === 'asset' || a.type === 'expense';
        const balancePaise = isDebitNormal ? debitPaise - creditPaise : creditPaise - debitPaise;
        return {
            id: a._id.toString(),
            code: a.code,
            name: a.name,
            type: a.type,
            subType: a.subType,
            isSystem: a.isSystem,
            debitPaise,
            creditPaise,
            balancePaise,
        };
    });
}
export async function createAccount(businessId, input) {
    await ensureChartOfAccounts(businessId);
    const existing = await Account.findOne({ businessId, code: input.code.toUpperCase() }).lean();
    if (existing)
        throw new ConflictError(`Account code ${input.code} already exists`);
    const acc = await Account.create({
        businessId,
        code: input.code.toUpperCase(),
        name: input.name,
        type: input.type,
        subType: input.subType,
        isSystem: false,
    });
    return { id: acc._id.toString(), code: acc.code, name: acc.name, type: acc.type };
}
export async function postJournalEntry(params) {
    const { businessId, userId, input } = params;
    await ensureChartOfAccounts(businessId);
    const entryDate = input.entryDate ? new Date(input.entryDate) : new Date();
    if (Number.isNaN(entryDate.getTime()))
        throw new BadRequestError('Invalid entryDate');
    await assertPeriodUnlocked(businessId, entryDate);
    let totalDebitPaise = 0;
    let totalCreditPaise = 0;
    const accountDocs = await Account.find({
        _id: { $in: input.lines.map((l) => l.accountId) },
        businessId,
        isActive: true,
    }).lean();
    const accMap = new Map(accountDocs.map((a) => [a._id.toString(), a]));
    const resolvedLines = input.lines.map((line) => {
        const acc = accMap.get(line.accountId);
        if (!acc)
            throw new NotFoundError(`Account ${line.accountId} not found`);
        if (line.debitPaise > 0 && line.creditPaise > 0) {
            throw new BadRequestError('A single journal line cannot have both debit and credit');
        }
        if (line.debitPaise === 0 && line.creditPaise === 0) {
            throw new BadRequestError('Journal line must have either debit or credit > 0');
        }
        totalDebitPaise += line.debitPaise;
        totalCreditPaise += line.creditPaise;
        return {
            accountId: acc._id,
            accountCode: acc.code,
            accountName: acc.name,
            accountType: acc.type,
            debitPaise: line.debitPaise,
            creditPaise: line.creditPaise,
        };
    });
    if (totalDebitPaise <= 0 || totalDebitPaise !== totalCreditPaise) {
        throw new AppError(`Journal entry is unbalanced (debits: ${totalDebitPaise}, credits: ${totalCreditPaise})`, 400, 'UNBALANCED_JOURNAL_ENTRY');
    }
    const entryNo = await nextJournalNo(businessId);
    const entry = await JournalEntry.create({
        businessId,
        branchId: input.branchId ? new mongoose.Types.ObjectId(input.branchId) : null,
        entryNo,
        entryDate,
        sourceType: input.sourceType,
        referenceNo: input.referenceNo,
        memo: input.memo,
        lines: resolvedLines,
        totalDebitPaise,
        totalCreditPaise,
        status: 'posted',
        reversesEntryId: input.reversesEntryId
            ? new mongoose.Types.ObjectId(input.reversesEntryId)
            : null,
        createdBy: userId,
    });
    await recordAuditLog({
        userId,
        businessId,
        action: 'finance.journal_posted',
        resourceType: 'JournalEntry',
        resourceId: entry._id.toString(),
        metadata: { entryNo, totalDebitPaise, sourceType: input.sourceType },
    });
    return entry;
}
export async function postQuickFinanceTransaction(params) {
    const { businessId, userId, input } = params;
    await ensureChartOfAccounts(businessId);
    const defaultCounterCode = {
        expense: '5100', // Operating Expenses
        income: '4100', // Other Business Income
        receipt: '1100', // Accounts Receivable
        voucher: '2010', // Accounts Payable
    };
    let counterAccountId = input.counterAccountId;
    if (!counterAccountId) {
        const defAcc = await Account.findOne({
            businessId,
            code: defaultCounterCode[input.type],
        }).lean();
        if (!defAcc)
            throw new NotFoundError('Default counter account not found');
        counterAccountId = defAcc._id.toString();
    }
    // Debit/Credit assignment per double-entry rules
    const lines = input.type === 'expense' || input.type === 'voucher'
        ? [
            { accountId: counterAccountId, debitPaise: input.amountPaise, creditPaise: 0 },
            { accountId: input.paymentAccountId, debitPaise: 0, creditPaise: input.amountPaise },
        ]
        : [
            { accountId: input.paymentAccountId, debitPaise: input.amountPaise, creditPaise: 0 },
            { accountId: counterAccountId, debitPaise: 0, creditPaise: input.amountPaise },
        ];
    return postJournalEntry({
        businessId,
        userId,
        input: {
            branchId: input.branchId,
            entryDate: input.entryDate,
            sourceType: input.type,
            referenceNo: input.referenceNo,
            memo: input.memo,
            lines,
        },
    });
}
export async function reverseJournalEntry(businessId, entryId, userId, reason) {
    const original = await JournalEntry.findOne({ _id: entryId, businessId });
    if (!original)
        throw new NotFoundError('Journal entry not found');
    if (original.status === 'reversed') {
        throw new BadRequestError('Journal entry has already been reversed');
    }
    await assertPeriodUnlocked(businessId, original.entryDate);
    const reversal = await postJournalEntry({
        businessId,
        userId,
        input: {
            branchId: original.branchId?.toString() ?? null,
            sourceType: 'reversal',
            referenceNo: original.entryNo,
            memo: `Reversal of ${original.entryNo}: ${reason}`,
            reversesEntryId: original._id.toString(),
            lines: original.lines.map((l) => ({
                accountId: l.accountId.toString(),
                debitPaise: l.creditPaise,
                creditPaise: l.debitPaise,
            })),
        },
    });
    original.status = 'reversed';
    original.reversedByEntryId = reversal._id;
    await original.save();
    return reversal;
}
export async function listJournalEntries(businessId, filters) {
    const query = { businessId };
    if (filters.branchId && filters.branchId !== 'all') {
        query.branchId = filters.branchId;
    }
    if (filters.sourceType && filters.sourceType !== 'All') {
        query.sourceType = filters.sourceType;
    }
    if (filters.startDate || filters.endDate) {
        const dateRange = {};
        if (filters.startDate)
            dateRange.$gte = new Date(filters.startDate);
        if (filters.endDate) {
            const end = new Date(filters.endDate);
            end.setHours(23, 59, 59, 999);
            dateRange.$lte = end;
        }
        query.entryDate = dateRange;
    }
    const docs = await JournalEntry.find(query).sort({ entryDate: -1, createdAt: -1 }).limit(100).lean();
    return docs.map((e) => ({
        id: e._id.toString(),
        entryNo: e.entryNo,
        entryDate: e.entryDate.toISOString(),
        sourceType: e.sourceType,
        referenceNo: e.referenceNo ?? '',
        memo: e.memo,
        totalDebitPaise: e.totalDebitPaise,
        totalCreditPaise: e.totalCreditPaise,
        status: e.status,
        reconciled: e.reconciled,
        lines: e.lines.map((l) => ({
            accountCode: l.accountCode,
            accountName: l.accountName,
            debitPaise: l.debitPaise,
            creditPaise: l.creditPaise,
        })),
    }));
}
export async function toggleBankReconciliation(businessId, entryId) {
    const entry = await JournalEntry.findOne({ _id: entryId, businessId });
    if (!entry)
        throw new NotFoundError('Journal entry not found');
    entry.reconciled = !entry.reconciled;
    entry.reconciledAt = entry.reconciled ? new Date() : null;
    await entry.save();
    return { id: entry._id.toString(), reconciled: entry.reconciled };
}
export async function getAccountStatement(businessId, accountId) {
    const account = await Account.findOne({ _id: accountId, businessId }).lean();
    if (!account)
        throw new NotFoundError('Account not found');
    const entries = await JournalEntry.find({
        businessId,
        status: 'posted',
        'lines.accountId': account._id,
    })
        .sort({ entryDate: -1 })
        .limit(100)
        .lean();
    const rows = entries.map((e) => {
        const line = e.lines.find((l) => l.accountId.toString() === accountId);
        return {
            entryId: e._id.toString(),
            entryNo: e.entryNo,
            entryDate: e.entryDate.toISOString(),
            memo: e.memo,
            debitPaise: line.debitPaise,
            creditPaise: line.creditPaise,
        };
    });
    return {
        account: { id: account._id.toString(), code: account.code, name: account.name, type: account.type },
        rows,
    };
}
export async function setPeriodLock(businessId, userId, lockedThroughDate, reason) {
    const lockDate = new Date(lockedThroughDate);
    lockDate.setHours(23, 59, 59, 999);
    const doc = await FinancialPeriodLock.findOneAndUpdate({ businessId }, { $set: { lockedThroughDate: lockDate, lockedBy: userId, reason } }, { upsert: true, new: true });
    return { lockedThroughDate: doc.lockedThroughDate.toISOString(), reason: doc.reason ?? '' };
}
export async function getFinancialReports(params) {
    await ensureChartOfAccounts(params.businessId);
    const businessObjId = new mongoose.Types.ObjectId(params.businessId);
    const match = {
        businessId: businessObjId,
        status: { $in: ['posted', 'reversed'] },
    };
    if (params.branchId && params.branchId !== 'all') {
        match.branchId = new mongoose.Types.ObjectId(params.branchId);
    }
    if (params.startDate || params.endDate) {
        const dateRange = {};
        if (params.startDate)
            dateRange.$gte = new Date(params.startDate);
        if (params.endDate) {
            const end = new Date(params.endDate);
            end.setHours(23, 59, 59, 999);
            dateRange.$lte = end;
        }
        match.entryDate = dateRange;
    }
    const [accounts, ledgerAgg, invAgg, purAgg, stockBalDocs, lockDoc] = await Promise.all([
        Account.find({ businessId: businessObjId, isActive: true }).sort({ code: 1 }).lean(),
        JournalEntry.aggregate([
            { $match: match },
            { $unwind: '$lines' },
            {
                $group: {
                    _id: '$lines.accountId',
                    debitPaise: { $sum: '$lines.debitPaise' },
                    creditPaise: { $sum: '$lines.creditPaise' },
                },
            },
        ]),
        Invoice.aggregate([
            {
                $match: {
                    businessId: businessObjId,
                    status: { $in: ['Paid', 'Pending', 'Overdue'] },
                },
            },
            {
                $group: {
                    _id: null,
                    salesPaise: { $sum: '$totalPaise' },
                    receivablesPaise: { $sum: '$balanceDuePaise' },
                    outputGstPaise: { $sum: '$gstPaise' },
                },
            },
        ]),
        Purchase.aggregate([
            {
                $match: {
                    businessId: businessObjId,
                    goodsReceiptConfirmed: true,
                    purchaseType: { $ne: 'purchase_return' },
                },
            },
            {
                $group: {
                    _id: null,
                    purchasedPaise: { $sum: '$totalPaise' },
                    payablesPaise: { $sum: '$balanceDuePaise' },
                    inputGstPaise: { $sum: '$gstPaise' },
                },
            },
        ]),
        StockBalance.find({ businessId: businessObjId })
            .populate('productId', 'purchasePricePaise')
            .lean(),
        FinancialPeriodLock.findOne({ businessId: businessObjId }).lean(),
    ]);
    const ledgerMap = new Map(ledgerAgg.map((r) => [r._id.toString(), r]));
    let trialDebitTotal = 0;
    let trialCreditTotal = 0;
    let totalIncomePaise = 0;
    let totalExpensePaise = 0;
    let totalAssetsPaise = 0;
    let totalLiabilitiesPaise = 0;
    let totalEquityPaise = 0;
    let cashAndBankPaise = 0;
    const trialBalance = accounts.map((acc) => {
        const row = ledgerMap.get(acc._id.toString());
        const debitPaise = row?.debitPaise ?? 0;
        const creditPaise = row?.creditPaise ?? 0;
        trialDebitTotal += debitPaise;
        trialCreditTotal += creditPaise;
        const isDebitNormal = acc.type === 'asset' || acc.type === 'expense';
        const netPaise = isDebitNormal ? debitPaise - creditPaise : creditPaise - debitPaise;
        if (acc.type === 'income')
            totalIncomePaise += netPaise;
        if (acc.type === 'expense')
            totalExpensePaise += netPaise;
        if (acc.type === 'asset')
            totalAssetsPaise += netPaise;
        if (acc.type === 'liability')
            totalLiabilitiesPaise += netPaise;
        if (acc.type === 'equity')
            totalEquityPaise += netPaise;
        if (acc.subType === 'cash' || acc.subType === 'bank')
            cashAndBankPaise += netPaise;
        return {
            accountId: acc._id.toString(),
            code: acc.code,
            name: acc.name,
            type: acc.type,
            debitPaise,
            creditPaise,
            netPaise,
        };
    });
    const operationalInventoryPaise = stockBalDocs.reduce((sum, b) => sum + b.quantity * (b.productId?.purchasePricePaise ?? 0), 0);
    const operationalSalesPaise = invAgg[0]?.salesPaise ?? 0;
    const operationalReceivablesPaise = invAgg[0]?.receivablesPaise ?? 0;
    const operationalPayablesPaise = purAgg[0]?.payablesPaise ?? 0;
    const netProfitPaise = totalIncomePaise - totalExpensePaise;
    return {
        disclaimer: 'Management Report — Unaudited Internal Financial Summary (Not Legally Certified)',
        periodLock: lockDoc ? lockDoc.lockedThroughDate.toISOString() : null,
        trialBalance: {
            rows: trialBalance,
            totalDebitPaise: trialDebitTotal,
            totalCreditPaise: trialCreditTotal,
            isBalanced: trialDebitTotal === trialCreditTotal,
        },
        profitAndLoss: {
            incomePaise: totalIncomePaise,
            expensePaise: totalExpensePaise,
            netProfitPaise,
            operationalSalesPaise,
        },
        balanceSheet: {
            assetsPaise: totalAssetsPaise,
            liabilitiesPaise: totalLiabilitiesPaise,
            equityAndEarningsPaise: totalEquityPaise + netProfitPaise,
        },
        cashFlow: {
            cashAndBankBalancePaise: cashAndBankPaise,
        },
        reconciliation: {
            operationalReceivablesPaise,
            operationalPayablesPaise,
            operationalInventoryValuationPaise: operationalInventoryPaise,
            outputGstPaise: invAgg[0]?.outputGstPaise ?? 0,
            inputGstPaise: purAgg[0]?.inputGstPaise ?? 0,
        },
    };
}
