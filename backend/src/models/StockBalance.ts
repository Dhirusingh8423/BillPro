import { Schema, model, type Document, type Types } from 'mongoose';

export interface IStockBalance extends Document {
  _id: Types.ObjectId;
  businessId: Types.ObjectId;
  productId: Types.ObjectId;
  branchId: Types.ObjectId;
  warehouseId: Types.ObjectId;
  quantity: number;
  updatedAt: Date;
}

const stockBalanceSchema = new Schema<IStockBalance>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    warehouseId: { type: Schema.Types.ObjectId, ref: 'Warehouse', required: true, index: true },
    quantity: { type: Number, required: true, default: 0 },
  },
  { timestamps: true },
);

stockBalanceSchema.index({ businessId: 1, productId: 1, warehouseId: 1 }, { unique: true });

export const StockBalance = model<IStockBalance>('StockBalance', stockBalanceSchema);
