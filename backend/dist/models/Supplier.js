import { Schema, model } from 'mongoose';
const addressSchema = new Schema({
    line1: { type: String, trim: true, maxlength: 200 },
    city: { type: String, trim: true, maxlength: 80 },
    state: { type: String, trim: true, maxlength: 80 },
    pincode: { type: String, trim: true, maxlength: 12 },
}, { _id: false });
const supplierSchema = new Schema({
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 140 },
    contactPerson: { type: String, trim: true, maxlength: 120 },
    phone: { type: String, required: true, trim: true, maxlength: 20 },
    email: { type: String, trim: true, lowercase: true },
    gstin: { type: String, trim: true, uppercase: true, maxlength: 15 },
    address: { type: addressSchema, default: {} },
    city: { type: String, trim: true, maxlength: 80 },
    paymentTermsDays: { type: Number, default: 30, min: 0 },
    openingBalancePaise: { type: Number, default: 0 },
    totalPurchasedPaise: { type: Number, default: 0, min: 0 },
    outstandingPayablePaise: { type: Number, default: 0 },
    ordersCount: { type: Number, default: 0, min: 0 },
    notes: { type: String, trim: true, maxlength: 400 },
    isActive: { type: Boolean, default: true },
}, { timestamps: true });
supplierSchema.index({ businessId: 1, phone: 1 });
export const Supplier = model('Supplier', supplierSchema);
