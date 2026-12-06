import { createAccount, getAccountStatement, getFinancialReports, listAccounts, listJournalEntries, postJournalEntry, postQuickFinanceTransaction, reverseJournalEntry, setPeriodLock, toggleBankReconciliation, } from '../services/accounting.service.js';
export async function listAccountsController(req, res, next) {
    try {
        const accounts = await listAccounts(req.tenant.businessId);
        res.json({ success: true, data: { accounts } });
    }
    catch (err) {
        next(err);
    }
}
export async function createAccountController(req, res, next) {
    try {
        const account = await createAccount(req.tenant.businessId, req.body);
        res.status(201).json({ success: true, data: { account } });
    }
    catch (err) {
        next(err);
    }
}
export async function listJournalEntriesController(req, res, next) {
    try {
        const entries = await listJournalEntries(req.tenant.businessId, {
            startDate: req.query.startDate,
            endDate: req.query.endDate,
            branchId: req.query.branchId,
            sourceType: req.query.sourceType,
        });
        res.json({ success: true, data: { entries } });
    }
    catch (err) {
        next(err);
    }
}
export async function postJournalController(req, res, next) {
    try {
        const entry = await postJournalEntry({
            businessId: req.tenant.businessId,
            userId: req.auth.userId,
            input: req.body,
        });
        res.status(201).json({
            success: true,
            data: {
                entry: {
                    id: entry._id.toString(),
                    entryNo: entry.entryNo,
                    totalDebitPaise: entry.totalDebitPaise,
                    status: entry.status,
                },
            },
        });
    }
    catch (err) {
        next(err);
    }
}
export async function quickFinanceTxController(req, res, next) {
    try {
        const entry = await postQuickFinanceTransaction({
            businessId: req.tenant.businessId,
            userId: req.auth.userId,
            input: req.body,
        });
        res.status(201).json({
            success: true,
            data: {
                entry: {
                    id: entry._id.toString(),
                    entryNo: entry.entryNo,
                    totalDebitPaise: entry.totalDebitPaise,
                },
            },
        });
    }
    catch (err) {
        next(err);
    }
}
export async function reverseJournalController(req, res, next) {
    try {
        const reversal = await reverseJournalEntry(req.tenant.businessId, String(req.params.entryId), req.auth.userId, req.body.reason);
        res.status(201).json({
            success: true,
            data: {
                reversal: {
                    id: reversal._id.toString(),
                    entryNo: reversal.entryNo,
                },
            },
        });
    }
    catch (err) {
        next(err);
    }
}
export async function toggleReconciliationController(req, res, next) {
    try {
        const result = await toggleBankReconciliation(req.tenant.businessId, String(req.params.entryId));
        res.json({ success: true, data: result });
    }
    catch (err) {
        next(err);
    }
}
export async function accountStatementController(req, res, next) {
    try {
        const statement = await getAccountStatement(req.tenant.businessId, String(req.params.accountId));
        res.json({ success: true, data: statement });
    }
    catch (err) {
        next(err);
    }
}
export async function lockPeriodController(req, res, next) {
    try {
        const result = await setPeriodLock(req.tenant.businessId, req.auth.userId, req.body.lockedThroughDate, req.body.reason);
        res.json({ success: true, data: result });
    }
    catch (err) {
        next(err);
    }
}
export async function financialReportsController(req, res, next) {
    try {
        const reports = await getFinancialReports({
            businessId: req.tenant.businessId,
            startDate: req.query.startDate,
            endDate: req.query.endDate,
            branchId: req.query.branchId,
        });
        res.json({ success: true, data: reports });
    }
    catch (err) {
        next(err);
    }
}
