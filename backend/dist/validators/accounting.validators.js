import { z } from 'zod';
export const createAccountSchema = z.object({
    code: z.string().trim().toUpperCase().min(2).max(16),
    name: z.string().trim().min(2).max(120),
    type: z.enum(['asset', 'liability', 'equity', 'income', 'expense']),
    subType: z
        .enum(['cash', 'bank', 'receivable', 'payable', 'inventory', 'tax', 'general'])
        .default('general'),
});
export const postJournalSchema = z.object({
    branchId: z.string().optional().nullable(),
    entryDate: z.string().optional(),
    sourceType: z
        .enum(['manual', 'expense', 'income', 'receipt', 'voucher'])
        .default('manual'),
    referenceNo: z.string().trim().max(80).optional(),
    memo: z.string().trim().min(2, 'Memo is required').max(300),
    lines: z
        .array(z.object({
        accountId: z.string().min(1),
        debitPaise: z.coerce.number().int().min(0).default(0),
        creditPaise: z.coerce.number().int().min(0).default(0),
    }))
        .min(2, 'Journal entry requires at least 2 lines'),
});
export const quickFinanceTransactionSchema = z.object({
    type: z.enum(['expense', 'income', 'receipt', 'voucher']),
    branchId: z.string().optional().nullable(),
    paymentAccountId: z.string().min(1, 'Cash or Bank account is required'),
    counterAccountId: z.string().optional(),
    amountPaise: z.coerce.number().int().positive('Amount must be greater than 0'),
    entryDate: z.string().optional(),
    referenceNo: z.string().trim().max(80).optional(),
    memo: z.string().trim().min(2).max(300),
});
export const reverseJournalSchema = z.object({
    reason: z.string().trim().min(2, 'Reversal reason is required').max(200),
});
export const lockPeriodSchema = z.object({
    lockedThroughDate: z.string().min(1, 'Lock date is required'),
    reason: z.string().trim().max(200).optional(),
});
