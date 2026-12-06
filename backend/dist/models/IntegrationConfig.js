import { Schema, model } from 'mongoose';
const integrationConfigSchema = new Schema({
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    provider: {
        type: String,
        enum: [
            'whatsapp',
            'email',
            'sms',
            'payment_gateway',
            'gst_portal',
            'cloud_storage',
            'hardware',
        ],
        required: true,
    },
    enabled: { type: Boolean, default: false },
    settings: { type: Schema.Types.Mixed, default: {} },
    hasSecretConfigured: { type: Boolean, default: false },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });
integrationConfigSchema.index({ businessId: 1, provider: 1 }, { unique: true });
export const IntegrationConfig = model('IntegrationConfig', integrationConfigSchema);
