import { Schema, model, type Document, type Types } from 'mongoose';

export interface IProductVariant {
  sku: string;
  name: string;
  size?: string;
  color?: string;
  pricePaise: number;
  stock: number;
}

export interface IBulkTier {
  minQty: number;
  unitPricePaise: number;
}

export interface IProduct extends Document {
  _id: Types.ObjectId;
  businessId: Types.ObjectId;
  branchId?: Types.ObjectId | null;
  categoryId?: Types.ObjectId | null;
  name: string;
  sku: string;
  barcode?: string;
  category: string;
  brand?: string;
  description?: string;
  unit: string;
  purchasePricePaise: number;
  sellingPricePaise: number;
  pricePaise: number;
  costPaise: number;
  mrpPaise: number;
  hsn: string;
  gstCategory: 'taxable' | 'exempt' | 'nil_rated' | 'non_gst';
  gstRate: 0 | 5 | 12 | 18 | 28;
  taxInclusive: boolean;
  images: string[];
  variants: IProductVariant[];
  bulkTiers: IBulkTier[];
  warrantyMonths: number;
  scheduleType?: 'OTC' | 'H' | 'H1' | 'X';
  composition?: string;
  isWeightBased: boolean;
  trackSerialNumbers: boolean;
  trackBatches: boolean;
  allowNegativeStock: boolean;
  stock: number;
  lowStockThreshold: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const variantSchema = new Schema<IProductVariant>(
  {
    sku: { type: String, required: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    size: { type: String, trim: true },
    color: { type: String, trim: true },
    pricePaise: { type: Number, required: true, min: 0 },
    stock: { type: Number, default: 0 },
  },
  { _id: false },
);

const bulkTierSchema = new Schema<IBulkTier>(
  {
    minQty: { type: Number, required: true, min: 1 },
    unitPricePaise: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const productSchema = new Schema<IProduct>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', default: null, index: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', default: null, index: true },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    sku: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
    barcode: { type: String, trim: true, maxlength: 60, index: true },
    category: { type: String, required: true, trim: true, maxlength: 80 },
    brand: { type: String, trim: true, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 500 },
    unit: { type: String, default: 'pcs', trim: true, maxlength: 20 },
    purchasePricePaise: { type: Number, default: 0, min: 0 },
    sellingPricePaise: { type: Number, default: 0, min: 0 },
    pricePaise: { type: Number, required: true, min: 0 },
    costPaise: { type: Number, default: 0, min: 0 },
    mrpPaise: { type: Number, default: 0, min: 0 },
    hsn: { type: String, required: true, trim: true, maxlength: 12 },
    gstCategory: {
      type: String,
      enum: ['taxable', 'exempt', 'nil_rated', 'non_gst'],
      default: 'taxable',
    },
    gstRate: { type: Number, enum: [0, 5, 12, 18, 28], default: 18 },
    taxInclusive: { type: Boolean, default: false },
    images: { type: [String], default: [] },
    variants: { type: [variantSchema], default: [] },
    bulkTiers: { type: [bulkTierSchema], default: [] },
    warrantyMonths: { type: Number, default: 0, min: 0 },
    scheduleType: { type: String, enum: ['OTC', 'H', 'H1', 'X'], default: 'OTC' },
    composition: { type: String, trim: true, maxlength: 200 },
    isWeightBased: { type: Boolean, default: false },
    trackSerialNumbers: { type: Boolean, default: false },
    trackBatches: { type: Boolean, default: false },
    allowNegativeStock: { type: Boolean, default: false },
    stock: { type: Number, required: true, default: 0 },
    lowStockThreshold: { type: Number, default: 10, min: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

productSchema.index({ businessId: 1, sku: 1 }, { unique: true });

export const Product = model<IProduct>('Product', productSchema);
