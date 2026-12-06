import { Schema, model } from 'mongoose';
const serviceRecordSchema = new Schema({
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
}, { timestamps: true });
export const ServiceRecord = model('ServiceRecord', serviceRecordSchema);
