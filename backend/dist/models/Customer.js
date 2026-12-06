import { Schema, model } from 'mongoose';
const addressSchema = new Schema({
    line1: { type: String, trim: true, maxlength: 200 },
    city: { type: String, trim: true, maxlength: 80 },
    state: { type: String, trim: true, maxlength: 80 },
    pincode: { type: String, trim: true, maxlength: 12 },
}, { _id: false });
const customerSchema = new Schema({
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 140 },
    phone: { type: String, required: true, trim: true, maxlength: 20 },
    email: { type: String, trim: true, lowercase: true },
    type: { type: String, enum: ['B2B', 'B2C'], default: 'B2C' },
    category: {
        type: String,
        enum: ['Regular', 'Wholesale', 'VIP', 'Corporate'],
        default: 'Regular',
    },
    gstin: { type: String, trim: true, uppercase: true, maxlength: 15 },
    billingAddress: { type: addressSchema, default: {} },
    shippingAddress: { type: addressSchema, default: {} },
    city: { type: String, trim: true, maxlength: 80 },
    creditLimitPaise: { type: Number, default: 0, min: 0 },
    openingBalancePaise: { type: Number, default: 0 },
    totalSpentPaise: { type: Number, default: 0, min: 0 },
    outstandingPaise: { type: Number, default: 0 },
    ordersCount: { type: Number, default: 0, min: 0 },
    notes: { type: String, trim: true, maxlength: 400 },
    isActive: { type: Boolean, default: true },
}, { timestamps: true });
customerSchema.index({ businessId: 1, phone: 1 });
export const Customer = model('Customer', customerSchema);
