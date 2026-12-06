import { Schema, model, type Document, type Types } from 'mongoose';

export type BusinessCategory =
  | 'retail'
  | 'grocery'
  | 'clothing'
  | 'electronics'
  | 'pharmacy'
  | 'wholesale'
  | 'distributor'
  | 'restaurant'
  | 'cafe'
  | 'service'
  | 'agency';

export interface IBusinessModules {
  pos: boolean;
  inventory: boolean;
  gstReports: boolean;
  restaurantPos: boolean;
  purchases: boolean;
  accounting: boolean;
  hr: boolean;
}

export interface IBusiness extends Document {
  _id: Types.ObjectId;
  name: string;
  legalName?: string;
  businessType: BusinessCategory;
  logoUrl?: string;
  gstRegistered: boolean;
  gstin?: string;
  stateCode?: string;
  compositionScheme: boolean;
  phone?: string;
  email?: string;
  website?: string;
  address: {
    line1?: string;
    line2?: string;
    city?: string;
    state?: string;
    pincode?: string;
    country: string;
  };
  invoiceSettings: {
    prefix: string;
    nextNumber: number;
    termsAndConditions?: string;
    showLogo: boolean;
  };
  financialYearStartMonth: number;
  currencyCode: string;
  currencySymbol: string;
  modules: IBusinessModules;
  city?: string;
  ownerId: Types.ObjectId;
  subscriptionPlan: 'starter' | 'growth' | 'enterprise';
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const businessSchema = new Schema<IBusiness>(
  {
    name: { type: String, required: true, trim: true, maxlength: 140 },
    legalName: { type: String, trim: true, maxlength: 160 },
    businessType: {
      type: String,
      enum: [
        'retail',
        'grocery',
        'clothing',
        'electronics',
        'pharmacy',
        'wholesale',
        'distributor',
        'restaurant',
        'cafe',
        'service',
        'agency',
      ],
      default: 'retail',
    },
    logoUrl: { type: String, default: undefined },
    gstRegistered: { type: Boolean, default: false },
    gstin: { type: String, trim: true, uppercase: true, maxlength: 15 },
    stateCode: { type: String, trim: true, maxlength: 2 },
    compositionScheme: { type: Boolean, default: false },
    phone: { type: String, trim: true, maxlength: 20 },
    email: { type: String, trim: true, lowercase: true },
    website: { type: String, trim: true, maxlength: 160 },
    address: {
      line1: { type: String, trim: true, maxlength: 200 },
      line2: { type: String, trim: true, maxlength: 200 },
      city: { type: String, trim: true, maxlength: 80 },
      state: { type: String, trim: true, maxlength: 80 },
      pincode: { type: String, trim: true, maxlength: 12 },
      country: { type: String, trim: true, default: 'India' },
    },
    invoiceSettings: {
      prefix: { type: String, trim: true, uppercase: true, default: 'BP', maxlength: 12 },
      nextNumber: { type: Number, default: 1, min: 1 },
      termsAndConditions: { type: String, trim: true, maxlength: 500 },
      showLogo: { type: Boolean, default: true },
    },
    financialYearStartMonth: { type: Number, default: 4, min: 1, max: 12 },
    currencyCode: { type: String, default: 'INR', uppercase: true, maxlength: 6 },
    currencySymbol: { type: String, default: '₹', maxlength: 4 },
    modules: {
      pos: { type: Boolean, default: true },
      inventory: { type: Boolean, default: true },
      gstReports: { type: Boolean, default: true },
      restaurantPos: { type: Boolean, default: false },
      purchases: { type: Boolean, default: true },
      accounting: { type: Boolean, default: true },
      hr: { type: Boolean, default: false },
    },
    city: { type: String, trim: true, maxlength: 80 },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    subscriptionPlan: {
      type: String,
      enum: ['starter', 'growth', 'enterprise'],
      default: 'starter',
    },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export const Business = model<IBusiness>('Business', businessSchema);
