import { Schema, model, type Document, type Types } from 'mongoose';

export interface IPartyLedgerEntry extends Document {
  _id: Types.ObjectId;
  businessId: Types.ObjectId;
  partyType: 'customer' | 'supplier';
  partyId: Types.ObjectId;
  entryType:
    | 'opening_balance'
    | 'invoice'
    | 'purchase_bill'
    | 'payment_received'
    | 'payment_made'
    | 'adjustment';
  referenceNo?: string;
  debitPaise: number;
  creditPaise: number;
  balanceAfterPaise: number;
  note?: string;
  entryDate: Date;
  createdAt: Date;
}

const partyLedgerEntrySchema = new Schema<IPartyLedgerEntry>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    partyType: { type: String, enum: ['customer', 'supplier'], required: true, index: true },
    partyId: { type: Schema.Types.ObjectId, required: true, index: true },
    entryType: {
      type: String,
      enum: [
        'opening_balance',
        'invoice',
        'purchase_bill',
        'payment_received',
        'payment_made',
        'adjustment',
      ],
      required: true,
    },
    referenceNo: { type: String, trim: true },
    debitPaise: { type: Number, default: 0, min: 0 },
    creditPaise: { type: Number, default: 0, min: 0 },
    balanceAfterPaise: { type: Number, required: true },
    note: { type: String, trim: true, maxlength: 300 },
    entryDate: { type: Date, required: true, index: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

export const PartyLedgerEntry = model<IPartyLedgerEntry>(
  'PartyLedgerEntry',
  partyLedgerEntrySchema,
);
