import { Schema, model, type Document, type Types } from 'mongoose';

export type InvoiceType =
  | 'tax_invoice'
  | 'bill_of_supply'
  | 'proforma'
  | 'export_invoice'
  | 'credit_note'
  | 'debit_note';

export interface IInvoiceItem {
  productId?: Types.ObjectId | null;
  sku?: string;
  name: string;
  category: string;
  hsn?: string;
  qty: number;
  unitPricePaise: number;
  discountPaise: number;
  taxablePaise: number;
  gstRate: number;
  cessRate?: number;
  taxInclusive: boolean;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  cessPaise?: number;
  lineTotalPaise: number;
}

export interface IInvoicePaymentSplit {
  mode: 'Cash' | 'UPI' | 'Card' | 'Bank Transfer';
  amountPaise: number;
  reference?: string;
}

export interface IInvoice extends Document {
  _id: Types.ObjectId;
  businessId: Types.ObjectId;
  branchId: Types.ObjectId;
  warehouseId?: Types.ObjectId | null;
  customerId?: Types.ObjectId | null;
  customerName: string;
  customerPhone?: string;
  customerGstin?: string;
  invoiceType: InvoiceType;
  financialYear: string;
  placeOfSupplyCode: string;
  reverseCharge: boolean;
  linkedInvoiceId?: Types.ObjectId | null;
  linkedInvoiceNo?: string;
  invoiceNo: string;
  idempotencyKey?: string;
  issuedAt: Date;
  dueAt: Date;
  isInterState: boolean;
  paymentMode: 'UPI' | 'Card' | 'Cash' | 'Bank Transfer' | 'Split' | 'Credit';
  payments: IInvoicePaymentSplit[];
  subtotalPaise: number;
  discountPaise: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  cessPaise: number;
  gstPaise: number;
  roundOffPaise: number;
  totalPaise: number;
  paidPaise: number;
  balanceDuePaise: number;
  status: 'Paid' | 'Pending' | 'Overdue' | 'Draft' | 'Cancelled';
  cancellationReason?: string;
  cancelledAt?: Date | null;
  items: IInvoiceItem[];
  createdBy?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const invoiceItemSchema = new Schema<IInvoiceItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', default: null },
    sku: { type: String, trim: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    hsn: { type: String, trim: true },
    qty: { type: Number, required: true, min: 1 },
    unitPricePaise: { type: Number, required: true, min: 0 },
    discountPaise: { type: Number, default: 0, min: 0 },
    taxablePaise: { type: Number, default: 0, min: 0 },
    gstRate: { type: Number, required: true, min: 0 },
    cessRate: { type: Number, default: 0, min: 0 },
    taxInclusive: { type: Boolean, default: false },
    cgstPaise: { type: Number, default: 0, min: 0 },
    sgstPaise: { type: Number, default: 0, min: 0 },
    igstPaise: { type: Number, default: 0, min: 0 },
    cessPaise: { type: Number, default: 0, min: 0 },
    lineTotalPaise: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const paymentSplitSchema = new Schema<IInvoicePaymentSplit>(
  {
    mode: { type: String, enum: ['Cash', 'UPI', 'Card', 'Bank Transfer'], required: true },
    amountPaise: { type: Number, required: true, min: 0 },
    reference: { type: String, trim: true },
  },
  { _id: false },
);

const invoiceSchema = new Schema<IInvoice>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    warehouseId: { type: Schema.Types.ObjectId, ref: 'Warehouse', default: null },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', default: null },
    customerName: { type: String, required: true, trim: true },
    customerPhone: { type: String, trim: true },
    customerGstin: { type: String, trim: true, uppercase: true },
    invoiceType: {
      type: String,
      enum: ['tax_invoice', 'bill_of_supply', 'proforma', 'export_invoice', 'credit_note', 'debit_note'],
      default: 'tax_invoice',
      index: true,
    },
    financialYear: { type: String, default: '26-27', trim: true },
    placeOfSupplyCode: { type: String, default: '27', trim: true },
    reverseCharge: { type: Boolean, default: false },
    linkedInvoiceId: { type: Schema.Types.ObjectId, ref: 'Invoice', default: null },
    linkedInvoiceNo: { type: String, trim: true },
    invoiceNo: { type: String, required: true, trim: true },
    idempotencyKey: { type: String, trim: true },
    issuedAt: { type: Date, required: true, index: true },
    dueAt: { type: Date, required: true },
    isInterState: { type: Boolean, default: false },
    paymentMode: {
      type: String,
      enum: ['UPI', 'Card', 'Cash', 'Bank Transfer', 'Split', 'Credit'],
      default: 'UPI',
    },
    payments: { type: [paymentSplitSchema], default: [] },
    subtotalPaise: { type: Number, default: 0, min: 0 },
    discountPaise: { type: Number, default: 0, min: 0 },
    taxablePaise: { type: Number, required: true, min: 0 },
    cgstPaise: { type: Number, default: 0, min: 0 },
    sgstPaise: { type: Number, default: 0, min: 0 },
    igstPaise: { type: Number, default: 0, min: 0 },
    cessPaise: { type: Number, default: 0, min: 0 },
    gstPaise: { type: Number, required: true, min: 0 },
    roundOffPaise: { type: Number, default: 0 },
    totalPaise: { type: Number, required: true, min: 0 },
    paidPaise: { type: Number, required: true, min: 0 },
    balanceDuePaise: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ['Paid', 'Pending', 'Overdue', 'Draft', 'Cancelled'],
      default: 'Paid',
      index: true,
    },
    cancellationReason: { type: String, trim: true },
    cancelledAt: { type: Date, default: null },
    items: { type: [invoiceItemSchema], default: [] },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true },
);

invoiceSchema.index({ businessId: 1, invoiceNo: 1 }, { unique: true });
invoiceSchema.index(
  { businessId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } },
);

export const Invoice = model<IInvoice>('Invoice', invoiceSchema);
