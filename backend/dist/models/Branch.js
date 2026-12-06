import { Schema, model } from 'mongoose';
const branchSchema = new Schema({
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    code: { type: String, required: true, trim: true, uppercase: true, maxlength: 20 },
    phone: { type: String, trim: true, maxlength: 20 },
    email: { type: String, trim: true, lowercase: true },
    address: {
        line1: { type: String, trim: true, maxlength: 200 },
        city: { type: String, trim: true, maxlength: 80 },
        state: { type: String, trim: true, maxlength: 80 },
        pincode: { type: String, trim: true, maxlength: 12 },
    },
    city: { type: String, trim: true, maxlength: 80 },
    managerId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    settings: {
        invoicePrefixOverride: { type: String, trim: true, uppercase: true, maxlength: 12 },
        enablePos: { type: Boolean, default: true },
        receiptFooter: { type: String, trim: true, maxlength: 240 },
    },
    isHeadquarters: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
}, { timestamps: true });
branchSchema.index({ businessId: 1, code: 1 }, { unique: true });
export const Branch = model('Branch', branchSchema);
