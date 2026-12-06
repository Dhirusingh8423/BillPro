import { Schema, model } from 'mongoose';
const invoiceSequenceSchema = new Schema({
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true },
    financialYear: { type: String, required: true, trim: true },
    invoiceType: { type: String, required: true, trim: true },
    lastSeq: { type: Number, default: 0 },
});
invoiceSequenceSchema.index({ businessId: 1, financialYear: 1, invoiceType: 1 }, { unique: true });
export const InvoiceSequence = model('InvoiceSequence', invoiceSequenceSchema);
