import { Schema, model } from 'mongoose';
const auditLogSchema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', default: null, index: true },
    action: { type: String, required: true, trim: true, index: true },
    resourceType: { type: String, required: true, trim: true },
    resourceId: { type: String, trim: true },
    metadata: { type: Schema.Types.Mixed },
    ipAddress: { type: String, maxlength: 64 },
    userAgent: { type: String, maxlength: 300 },
}, { timestamps: { createdAt: true, updatedAt: false } });
export const AuditLog = model('AuditLog', auditLogSchema);
