import { Schema, model } from 'mongoose';
const heldCartSchema = new Schema({
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true },
    label: { type: String, required: true, trim: true, maxlength: 80 },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', default: null },
    discountPercent: { type: Number, default: 0, min: 0, max: 100 },
    items: [
        {
            productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
            name: { type: String, required: true },
            sku: { type: String, required: true },
            qty: { type: Number, required: true, min: 1 },
            unitPricePaise: { type: Number, required: true, min: 0 },
            gstRate: { type: Number, required: true, min: 0 },
        },
    ],
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: { createdAt: true, updatedAt: false } });
export const HeldCart = model('HeldCart', heldCartSchema);
