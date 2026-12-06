import { Schema, model } from 'mongoose';
const stockBalanceSchema = new Schema({
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    warehouseId: { type: Schema.Types.ObjectId, ref: 'Warehouse', required: true, index: true },
    quantity: { type: Number, required: true, default: 0 },
}, { timestamps: true });
stockBalanceSchema.index({ businessId: 1, productId: 1, warehouseId: 1 }, { unique: true });
export const StockBalance = model('StockBalance', stockBalanceSchema);
