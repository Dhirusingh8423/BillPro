import { Schema, model } from 'mongoose';
const stockBatchSchema = new Schema({
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true },
    warehouseId: { type: Schema.Types.ObjectId, ref: 'Warehouse', required: true },
    batchNumber: { type: String, required: true, trim: true, uppercase: true },
    expiryDate: { type: Date, default: null, index: true },
    quantity: { type: Number, required: true, default: 0 },
    costPaise: { type: Number, default: 0, min: 0 },
    serialNumbers: { type: [String], default: [] },
}, { timestamps: true });
stockBatchSchema.index({ businessId: 1, productId: 1, warehouseId: 1, batchNumber: 1 }, { unique: true });
export const StockBatch = model('StockBatch', stockBatchSchema);
