import { Schema, model, type Document, type Types } from 'mongoose';

export interface IDiningTable extends Document {
  _id: Types.ObjectId;
  businessId: Types.ObjectId;
  branchId: Types.ObjectId;
  tableNumber: string;
  capacity: number;
  status: 'available' | 'occupied' | 'reserved';
  reservation?: {
    guestName?: string;
    phone?: string;
    partySize?: number;
    reservedFor?: Date | null;
  };
  activeKotId?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const diningTableSchema = new Schema<IDiningTable>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    tableNumber: { type: String, required: true, trim: true, maxlength: 20 },
    capacity: { type: Number, default: 4, min: 1 },
    status: {
      type: String,
      enum: ['available', 'occupied', 'reserved'],
      default: 'available',
    },
    reservation: {
      guestName: { type: String, trim: true },
      phone: { type: String, trim: true },
      partySize: { type: Number, min: 1 },
      reservedFor: { type: Date, default: null },
    },
    activeKotId: { type: Schema.Types.ObjectId, ref: 'KitchenTicket', default: null },
  },
  { timestamps: true },
);

diningTableSchema.index({ businessId: 1, branchId: 1, tableNumber: 1 }, { unique: true });

export const DiningTable = model<IDiningTable>('DiningTable', diningTableSchema);
