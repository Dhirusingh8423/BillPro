import { Schema, model } from 'mongoose';
const accountSchema = new Schema({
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
}, { timestamps: true });
accountSchema.index({ businessId: 1, code: 1 }, { unique: true });
export const Account = model('Account', accountSchema);
