import { Schema, model } from 'mongoose';
const financialPeriodLockSchema = new Schema({
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, unique: true },
    lockedThroughDate: { type: Date, required: true },
    lockedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    reason: { type: String, trim: true, maxlength: 200 },
}, { timestamps: true });
export const FinancialPeriodLock = model('FinancialPeriodLock', financialPeriodLockSchema);
