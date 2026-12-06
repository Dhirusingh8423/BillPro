import type { NextFunction, Request, Response } from 'express';
import {
  createAccount,
  getAccountStatement,
  getFinancialReports,
  listAccounts,
  listJournalEntries,
  postJournalEntry,
  postQuickFinanceTransaction,
  reverseJournalEntry,
  setPeriodLock,
  toggleBankReconciliation,
} from '../services/accounting.service.js';

export async function listAccountsController(req: Request, res: Response, next: NextFunction) {
  try {
    const accounts = await listAccounts(req.tenant!.businessId);
    res.json({ success: true, data: { accounts } });
  } catch (err) {
    next(err);
  }
}

export async function createAccountController(req: Request, res: Response, next: NextFunction) {
  try {
    const account = await createAccount(req.tenant!.businessId, req.body);
    res.status(201).json({ success: true, data: { account } });
  } catch (err) {
    next(err);
  }
}

export async function listJournalEntriesController(req: Request, res: Response, next: NextFunction) {
  try {
    const entries = await listJournalEntries(req.tenant!.businessId, {
      startDate: req.query.startDate as string | undefined,
      endDate: req.query.endDate as string | undefined,
      branchId: req.query.branchId as string | undefined,
      sourceType: req.query.sourceType as string | undefined,
    });
    res.json({ success: true, data: { entries } });
  } catch (err) {
    next(err);
  }
}

export async function postJournalController(req: Request, res: Response, next: NextFunction) {
  try {
    const entry = await postJournalEntry({
      businessId: req.tenant!.businessId,
      userId: req.auth!.userId,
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
  } catch (err) {
    next(err);
  }
}

export async function quickFinanceTxController(req: Request, res: Response, next: NextFunction) {
  try {
    const entry = await postQuickFinanceTransaction({
      businessId: req.tenant!.businessId,
      userId: req.auth!.userId,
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
  } catch (err) {
    next(err);
  }
}

export async function reverseJournalController(req: Request, res: Response, next: NextFunction) {
  try {
    const reversal = await reverseJournalEntry(
      req.tenant!.businessId,
      String(req.params.entryId),
      req.auth!.userId,
      req.body.reason,
    );
    res.status(201).json({
      success: true,
      data: {
        reversal: {
          id: reversal._id.toString(),
          entryNo: reversal.entryNo,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function toggleReconciliationController(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await toggleBankReconciliation(
      req.tenant!.businessId,
      String(req.params.entryId),
    );
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function accountStatementController(req: Request, res: Response, next: NextFunction) {
  try {
    const statement = await getAccountStatement(
      req.tenant!.businessId,
      String(req.params.accountId),
    );
    res.json({ success: true, data: statement });
  } catch (err) {
    next(err);
  }
}

export async function lockPeriodController(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await setPeriodLock(
      req.tenant!.businessId,
      req.auth!.userId,
      req.body.lockedThroughDate,
      req.body.reason,
    );
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function financialReportsController(req: Request, res: Response, next: NextFunction) {
  try {
    const reports = await getFinancialReports({
      businessId: req.tenant!.businessId,
      startDate: req.query.startDate as string | undefined,
      endDate: req.query.endDate as string | undefined,
      branchId: req.query.branchId as string | undefined,
    });
    res.json({ success: true, data: reports });
  } catch (err) {
    next(err);
  }
}
