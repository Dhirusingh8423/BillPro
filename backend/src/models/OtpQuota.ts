import { Schema, model, type Document } from 'mongoose';

export interface IOtpQuota extends Document {
  email: string;
  usedCount: number;
  lastSentAt: Date;
  expiresAt: Date;
}

const otpQuotaSchema = new Schema<IOtpQuota>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    usedCount: { type: Number, default: 0 },
    lastSentAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

otpQuotaSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const OtpQuota = model<IOtpQuota>('OtpQuota', otpQuotaSchema);
