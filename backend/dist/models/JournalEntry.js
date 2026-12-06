import { Schema, model } from 'mongoose';
const journalLineSchema = new Schema({
    accountId: { type: Schema.Types.ObjectId, ref: 'Account', required: true },
    accountCode: { type: String, required: true },
    accountName: { type: String, required: true },
    accountType: {
        type: String,
        enum: ['asset', 'liability', 'equity', 'income', 'expense'],
        required: true,
    },
    debitPaise: { type: Number, default: 0, min: 0 },
    creditPaise: { type: Number, default: 0, min: 0 },
}, { _id: false });
const journalEntrySchema = new Schema({
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', default: null, index: true },
    entryNo: { type: String, required: true, trim: true },
    entryDate: { type: Date, required: true, index: true },
    sourceType: {
        type: String,
        enum: ['manual', 'expense', 'income', 'receipt', 'voucher', 'reversal'],
        default: 'manual',
    },
    referenceNo: { type: String, trim: true },
    memo: { type: String, required: true, trim: true, maxlength: 300 },
    lines: { type: [journalLineSchema], required: true },
    totalDebitPaise: { type: Number, required: true, min: 1 },
    totalCreditPaise: { type: Number, required: true, min: 1 },
    status: { type: String, enum: ['posted', 'reversed'], default: 'posted', index: true },
    reversesEntryId: { type: Schema.Types.ObjectId, ref: 'JournalEntry', default: null },
    reversedByEntryId: { type: Schema.Types.ObjectId, ref: 'JournalEntry', default: null },
    reconciled: { type: Boolean, default: false },
    reconciledAt: { type: Date, default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: { createdAt: true, updatedAt: false } });
journalEntrySchema.index({ businessId: 1, entryNo: 1 }, { unique: true });
export const JournalEntry = model('JournalEntry', journalEntrySchema);
