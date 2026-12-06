import { Schema, model, type Document, type Types } from 'mongoose';

export interface IServiceRecord extends Document {
  _id: Types.ObjectId;
  businessId: Types.ObjectId;
  recordType: 'warranty_claim' | 'quotation' | 'work_order';
  recordNo: string;
  customerId?: Types.ObjectId | null;
  customerName: string;
  productName: string;
  serialNumber?: string;
  warrantyExpiresAt?: Date | null;
  hoursLogged: number;
  hourlyRatePaise: number;
  totalPaise: number;
  status: 'open' | 'in_progress' | 'completed' | 'billed';
  notes?: string;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const serviceRecordSchema = new Schema<IServiceRecord>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    recordType: {
      type: String,
      enum: ['warranty_claim', 'quotation', 'work_order'],
      required: true,
    },
    recordNo: { type: String, required: true, trim: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', default: null },
    customerName: { type: String, required: true, trim: true },
    productName: { type: String, required: true, trim: true },
    serialNumber: { type: String, trim: true },
    warrantyExpiresAt: { type: Date, default: null },
    hoursLogged: { type: Number, default: 0, min: 0 },
    hourlyRatePaise: { type: Number, default: 0, min: 0 },
    totalPaise: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ['open', 'in_progress', 'completed', 'billed'],
      default: 'open',
    },
    notes: { type: String, trim: true, maxlength: 400 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

export const ServiceRecord = model<IServiceRecord>('ServiceRecord', serviceRecordSchema);
