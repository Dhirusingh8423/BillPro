import { Schema, model, type Document, type Types } from 'mongoose';

export type IntegrationProvider =
  | 'whatsapp'
  | 'email'
  | 'sms'
  | 'payment_gateway'
  | 'gst_portal'
  | 'cloud_storage'
  | 'hardware';

export interface IIntegrationConfig extends Document {
  _id: Types.ObjectId;
  businessId: Types.ObjectId;
  provider: IntegrationProvider;
  enabled: boolean;
  settings: Record<string, string | boolean | number>;
  hasSecretConfigured: boolean;
  updatedBy?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const integrationConfigSchema = new Schema<IIntegrationConfig>(
  {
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
  },
  { timestamps: true },
);

integrationConfigSchema.index({ businessId: 1, provider: 1 }, { unique: true });

export const IntegrationConfig = model<IIntegrationConfig>(
  'IntegrationConfig',
  integrationConfigSchema,
);
