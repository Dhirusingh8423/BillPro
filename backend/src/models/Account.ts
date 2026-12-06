import { Schema, model, type Document, type Types } from 'mongoose';

export type AccountType = 'asset' | 'liability' | 'equity' | 'income' | 'expense';
export type AccountSubType =
  | 'cash'
  | 'bank'
  | 'receivable'
  | 'payable'
  | 'inventory'
  | 'tax'
  | 'general';

export interface IAccount extends Document {
  _id: Types.ObjectId;
  businessId: Types.ObjectId;
  code: string;
  name: string;
  type: AccountType;
  subType: AccountSubType;
  isSystem: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const accountSchema = new Schema<IAccount>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    code: { type: String, required: true, trim: true, uppercase: true, maxlength: 16 },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    type: {
      type: String,
      enum: ['asset', 'liability', 'equity', 'income', 'expense'],
      required: true,
    },
    subType: {
      type: String,
      enum: ['cash', 'bank', 'receivable', 'payable', 'inventory', 'tax', 'general'],
      default: 'general',
    },
    isSystem: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

accountSchema.index({ businessId: 1, code: 1 }, { unique: true });

export const Account = model<IAccount>('Account', accountSchema);
