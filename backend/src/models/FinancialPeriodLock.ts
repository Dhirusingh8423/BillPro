import { Schema, model, type Document, type Types } from 'mongoose';

export interface IFinancialPeriodLock extends Document {
  _id: Types.ObjectId;
  businessId: Types.ObjectId;
  lockedThroughDate: Date;
  lockedBy: Types.ObjectId;
  reason?: string;
  updatedAt: Date;
}

const financialPeriodLockSchema = new Schema<IFinancialPeriodLock>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, unique: true },
    lockedThroughDate: { type: Date, required: true },
    lockedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    reason: { type: String, trim: true, maxlength: 200 },
  },
  { timestamps: true },
);

export const FinancialPeriodLock = model<IFinancialPeriodLock>(
  'FinancialPeriodLock',
  financialPeriodLockSchema,
);
