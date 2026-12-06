import { Schema, model, type Document, type Types } from 'mongoose';
import type { AccountType } from './Account.js';

export interface IJournalLine {
  accountId: Types.ObjectId;
  accountCode: string;
  accountName: string;
  accountType: AccountType;
  debitPaise: number;
  creditPaise: number;
}

export interface IJournalEntry extends Document {
  _id: Types.ObjectId;
  businessId: Types.ObjectId;
  branchId?: Types.ObjectId | null;
  entryNo: string;
  entryDate: Date;
  sourceType: 'manual' | 'expense' | 'income' | 'receipt' | 'voucher' | 'reversal';
  referenceNo?: string;
  memo: string;
  lines: IJournalLine[];
  totalDebitPaise: number;
  totalCreditPaise: number;
  status: 'posted' | 'reversed';
  reversesEntryId?: Types.ObjectId | null;
  reversedByEntryId?: Types.ObjectId | null;
  reconciled: boolean;
  reconciledAt?: Date | null;
  createdBy: Types.ObjectId;
  createdAt: Date;
}

const journalLineSchema = new Schema<IJournalLine>(
  {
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
  },
  { _id: false },
);

const journalEntrySchema = new Schema<IJournalEntry>(
  {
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
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

journalEntrySchema.index({ businessId: 1, entryNo: 1 }, { unique: true });

export const JournalEntry = model<IJournalEntry>('JournalEntry', journalEntrySchema);
