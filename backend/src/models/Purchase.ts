import { Schema, model, type Document, type Types } from 'mongoose';

export type PurchaseType = 'purchase_order' | 'purchase_bill' | 'grn' | 'purchase_return';

export interface IPurchaseItem {
  productId: Types.ObjectId;
  sku?: string;
  name: string;
  hsn?: string;
  qty: number;
  damagedQty: number;
  unitCostPaise: number;
  discountPaise: number;
  taxablePaise: number;
  gstRate: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  lineTotalPaise: number;
}

export interface IPurchasePayment {
  mode: 'Cash' | 'UPI' | 'Card' | 'Bank Transfer';
  amountPaise: number;
  reference?: string;
  paidAt: Date;
}

export interface IPurchase extends Document {
  _id: Types.ObjectId;
  businessId: Types.ObjectId;
  branchId: Types.ObjectId;
  warehouseId: Types.ObjectId;
  supplierId: Types.ObjectId;
  supplierName: string;
  supplierGstin?: string;
  purchaseType: PurchaseType;
  purchaseNo: string;
  supplierInvoiceNo?: string;
  linkedPurchaseId?: Types.ObjectId | null;
  linkedPurchaseNo?: string;
  goodsReceiptConfirmed: boolean;
  grnConfirmedAt?: Date | null;
  issuedAt: Date;
  dueAt: Date;
  isInterState: boolean;
  discountPercent: number;
  subtotalPaise: number;
  discountPaise: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  gstPaise: number;
  totalPaise: number;
  paidPaise: number;
  balanceDuePaise: number;
  payments: IPurchasePayment[];
  status: 'Draft' | 'Ordered' | 'Received' | 'Partial' | 'Paid' | 'Returned' | 'Cancelled';
  items: IPurchaseItem[];
  notes?: string;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const purchaseItemSchema = new Schema<IPurchaseItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    sku: { type: String, trim: true },
    name: { type: String, required: true, trim: true },
    hsn: { type: String, trim: true },
    qty: { type: Number, required: true, min: 1 },
    damagedQty: { type: Number, default: 0, min: 0 },
    unitCostPaise: { type: Number, required: true, min: 0 },
    discountPaise: { type: Number, default: 0, min: 0 },
    taxablePaise: { type: Number, required: true, min: 0 },
    gstRate: { type: Number, required: true, min: 0 },
    cgstPaise: { type: Number, default: 0, min: 0 },
    sgstPaise: { type: Number, default: 0, min: 0 },
    igstPaise: { type: Number, default: 0, min: 0 },
    lineTotalPaise: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const purchasePaymentSchema = new Schema<IPurchasePayment>(
  {
    mode: { type: String, enum: ['Cash', 'UPI', 'Card', 'Bank Transfer'], required: true },
    amountPaise: { type: Number, required: true, min: 0 },
    reference: { type: String, trim: true },
    paidAt: { type: Date, required: true },
  },
  { _id: false },
);

const purchaseSchema = new Schema<IPurchase>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    warehouseId: { type: Schema.Types.ObjectId, ref: 'Warehouse', required: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', required: true, index: true },
    supplierName: { type: String, required: true, trim: true },
    supplierGstin: { type: String, trim: true, uppercase: true },
    purchaseType: {
      type: String,
      enum: ['purchase_order', 'purchase_bill', 'grn', 'purchase_return'],
      default: 'purchase_bill',
      index: true,
    },
    purchaseNo: { type: String, required: true, trim: true },
    supplierInvoiceNo: { type: String, trim: true },
    linkedPurchaseId: { type: Schema.Types.ObjectId, ref: 'Purchase', default: null },
    linkedPurchaseNo: { type: String, trim: true },
    goodsReceiptConfirmed: { type: Boolean, default: false },
    grnConfirmedAt: { type: Date, default: null },
    issuedAt: { type: Date, required: true, index: true },
    dueAt: { type: Date, required: true },
    isInterState: { type: Boolean, default: false },
    discountPercent: { type: Number, default: 0, min: 0, max: 100 },
    subtotalPaise: { type: Number, default: 0, min: 0 },
    discountPaise: { type: Number, default: 0, min: 0 },
    taxablePaise: { type: Number, required: true, min: 0 },
    cgstPaise: { type: Number, default: 0, min: 0 },
    sgstPaise: { type: Number, default: 0, min: 0 },
    igstPaise: { type: Number, default: 0, min: 0 },
    gstPaise: { type: Number, required: true, min: 0 },
    totalPaise: { type: Number, required: true, min: 0 },
    paidPaise: { type: Number, default: 0, min: 0 },
    balanceDuePaise: { type: Number, default: 0, min: 0 },
    payments: { type: [purchasePaymentSchema], default: [] },
    status: {
      type: String,
      enum: ['Draft', 'Ordered', 'Received', 'Partial', 'Paid', 'Returned', 'Cancelled'],
      default: 'Ordered',
      index: true,
    },
    items: { type: [purchaseItemSchema], default: [] },
    notes: { type: String, trim: true, maxlength: 400 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

purchaseSchema.index({ businessId: 1, purchaseNo: 1 }, { unique: true });

export const Purchase = model<IPurchase>('Purchase', purchaseSchema);
