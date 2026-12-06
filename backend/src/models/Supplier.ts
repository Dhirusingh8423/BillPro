import { Schema, model, type Document, type Types } from 'mongoose';
import type { IPartyAddress } from './Customer.js';

export interface ISupplier extends Document {
  _id: Types.ObjectId;
  businessId: Types.ObjectId;
  name: string;
  contactPerson?: string;
  phone: string;
  email?: string;
  gstin?: string;
  address: IPartyAddress;
  city?: string;
  paymentTermsDays: number;
  openingBalancePaise: number;
  totalPurchasedPaise: number;
  outstandingPayablePaise: number;
  ordersCount: number;
  notes?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const addressSchema = new Schema<IPartyAddress>(
  {
    line1: { type: String, trim: true, maxlength: 200 },
    city: { type: String, trim: true, maxlength: 80 },
    state: { type: String, trim: true, maxlength: 80 },
    pincode: { type: String, trim: true, maxlength: 12 },
  },
  { _id: false },
);

const supplierSchema = new Schema<ISupplier>(
  {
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
  },
  { timestamps: true },
);

supplierSchema.index({ businessId: 1, phone: 1 });

export const Supplier = model<ISupplier>('Supplier', supplierSchema);
