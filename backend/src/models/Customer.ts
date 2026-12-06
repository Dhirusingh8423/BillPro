import { Schema, model, type Document, type Types } from 'mongoose';

export interface IPartyAddress {
  line1?: string;
  city?: string;
  state?: string;
  pincode?: string;
}

export interface ICustomer extends Document {
  _id: Types.ObjectId;
  businessId: Types.ObjectId;
  name: string;
  phone: string;
  email?: string;
  type: 'B2B' | 'B2C';
  category: 'Regular' | 'Wholesale' | 'VIP' | 'Corporate';
  gstin?: string;
  billingAddress: IPartyAddress;
  shippingAddress: IPartyAddress;
  city?: string;
  creditLimitPaise: number;
  openingBalancePaise: number;
  totalSpentPaise: number;
  outstandingPaise: number;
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

const customerSchema = new Schema<ICustomer>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 140 },
    phone: { type: String, required: true, trim: true, maxlength: 20 },
    email: { type: String, trim: true, lowercase: true },
    type: { type: String, enum: ['B2B', 'B2C'], default: 'B2C' },
    category: {
      type: String,
      enum: ['Regular', 'Wholesale', 'VIP', 'Corporate'],
      default: 'Regular',
    },
    gstin: { type: String, trim: true, uppercase: true, maxlength: 15 },
    billingAddress: { type: addressSchema, default: {} },
    shippingAddress: { type: addressSchema, default: {} },
    city: { type: String, trim: true, maxlength: 80 },
    creditLimitPaise: { type: Number, default: 0, min: 0 },
    openingBalancePaise: { type: Number, default: 0 },
    totalSpentPaise: { type: Number, default: 0, min: 0 },
    outstandingPaise: { type: Number, default: 0 },
    ordersCount: { type: Number, default: 0, min: 0 },
    notes: { type: String, trim: true, maxlength: 400 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

customerSchema.index({ businessId: 1, phone: 1 });

export const Customer = model<ICustomer>('Customer', customerSchema);
