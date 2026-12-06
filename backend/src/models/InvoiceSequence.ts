import { Schema, model, type Document, type Types } from 'mongoose';

export interface IInvoiceSequence extends Document {
  _id: Types.ObjectId;
  businessId: Types.ObjectId;
  financialYear: string;
  invoiceType: string;
  lastSeq: number;
}

const invoiceSequenceSchema = new Schema<IInvoiceSequence>({
  businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true },
  financialYear: { type: String, required: true, trim: true },
  invoiceType: { type: String, required: true, trim: true },
  lastSeq: { type: Number, default: 0 },
});

invoiceSequenceSchema.index(
  { businessId: 1, financialYear: 1, invoiceType: 1 },
  { unique: true },
);

export const InvoiceSequence = model<IInvoiceSequence>('InvoiceSequence', invoiceSequenceSchema);
