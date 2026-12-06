import { Schema, model, type Document, type Types } from 'mongoose';

export type StockMovementType = 'opening' | 'stock_in' | 'stock_out' | 'transfer' | 'adjustment';

export interface IStockMovement extends Document {
  _id: Types.ObjectId;
  businessId: Types.ObjectId;
  productId: Types.ObjectId;
  branchId: Types.ObjectId;
  warehouseId: Types.ObjectId;
  toWarehouseId?: Types.ObjectId | null;
  type: StockMovementType;
  quantityDelta: number;
  balanceAfter: number;
  unitCostPaise: number;
  totalValuePaise: number;
  batchNumber?: string;
  expiryDate?: Date | null;
  serialNumbers: string[];
  reference?: string;
  note?: string;
  createdBy: Types.ObjectId;
  createdAt: Date;
}

const stockMovementSchema = new Schema<IStockMovement>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    warehouseId: { type: Schema.Types.ObjectId, ref: 'Warehouse', required: true, index: true },
    toWarehouseId: { type: Schema.Types.ObjectId, ref: 'Warehouse', default: null },
    type: {
      type: String,
      enum: ['opening', 'stock_in', 'stock_out', 'transfer', 'adjustment'],
      required: true,
    },
    quantityDelta: { type: Number, required: true },
    balanceAfter: { type: Number, required: true },
    unitCostPaise: { type: Number, default: 0, min: 0 },
    totalValuePaise: { type: Number, default: 0 },
    batchNumber: { type: String, trim: true, uppercase: true },
    expiryDate: { type: Date, default: null },
    serialNumbers: { type: [String], default: [] },
    reference: { type: String, trim: true, maxlength: 120 },
    note: { type: String, trim: true, maxlength: 300 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

export const StockMovement = model<IStockMovement>('StockMovement', stockMovementSchema);
