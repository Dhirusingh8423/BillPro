import { Schema, model, type Document, type Types } from 'mongoose';

export interface IPayment extends Document {
  _id: Types.ObjectId;
  businessId: Types.ObjectId;
  branchId: Types.ObjectId;
  invoiceId: Types.ObjectId;
  invoiceNo: string;
  customerName: string;
  amountPaise: number;
  mode: 'UPI' | 'Card' | 'Cash' | 'Bank Transfer';
  status: 'Settled' | 'Pending';
  paidAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    invoiceId: { type: Schema.Types.ObjectId, ref: 'Invoice', required: true, index: true },
    invoiceNo: { type: String, required: true, trim: true },
    customerName: { type: String, required: true, trim: true },
    amountPaise: { type: Number, required: true, min: 0 },
    mode: {
      type: String,
      enum: ['UPI', 'Card', 'Cash', 'Bank Transfer'],
      required: true,
    },
    status: {
      type: String,
      enum: ['Settled', 'Pending'],
      default: 'Settled',
    },
    paidAt: { type: Date, required: true, index: true },
  },
  { timestamps: true },
);

export const Payment = model<IPayment>('Payment', paymentSchema);
