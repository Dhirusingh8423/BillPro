import { Schema, model, type Document, type Types } from 'mongoose';

export interface IKotItem {
  productId: Types.ObjectId;
  name: string;
  qty: number;
  unitPricePaise: number;
  gstRate: number;
  notes?: string;
}

export interface IKitchenTicket extends Document {
  _id: Types.ObjectId;
  businessId: Types.ObjectId;
  branchId: Types.ObjectId;
  tableId?: Types.ObjectId | null;
  tableNumber?: string;
  kotNo: string;
  waiterId?: Types.ObjectId | null;
  waiterName: string;
  items: IKotItem[];
  serviceChargePercent: number;
  splitCount: number;
  status: 'open' | 'preparing' | 'ready' | 'served' | 'billed';
  invoiceId?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const kotSchema = new Schema<IKitchenTicket>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    tableId: { type: Schema.Types.ObjectId, ref: 'DiningTable', default: null },
    tableNumber: { type: String, trim: true },
    kotNo: { type: String, required: true, trim: true },
    waiterId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    waiterName: { type: String, default: 'Staff', trim: true },
    items: [
      {
        productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
        name: { type: String, required: true },
        qty: { type: Number, required: true, min: 1 },
        unitPricePaise: { type: Number, required: true, min: 0 },
        gstRate: { type: Number, required: true, min: 0 },
        notes: { type: String, trim: true },
      },
    ],
    serviceChargePercent: { type: Number, default: 5, min: 0, max: 25 },
    splitCount: { type: Number, default: 1, min: 1 },
    status: {
      type: String,
      enum: ['open', 'preparing', 'ready', 'served', 'billed'],
      default: 'open',
      index: true,
    },
    invoiceId: { type: Schema.Types.ObjectId, ref: 'Invoice', default: null },
  },
  { timestamps: true },
);

export const KitchenTicket = model<IKitchenTicket>('KitchenTicket', kotSchema);
