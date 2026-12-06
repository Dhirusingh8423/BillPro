import { Schema, model } from 'mongoose';
const warehouseSchema = new Schema({
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    code: { type: String, required: true, trim: true, uppercase: true, maxlength: 20 },
    city: { type: String, trim: true, maxlength: 80 },
    isDefault: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
}, { timestamps: true });
warehouseSchema.index({ businessId: 1, code: 1 }, { unique: true });
export const Warehouse = model('Warehouse', warehouseSchema);
