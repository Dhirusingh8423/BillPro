import { Schema, model, type Document } from 'mongoose';

export type OtpPurpose = 'register' | 'login' | 'reset_password';

export interface IEmailOtp extends Document {
  email: string;
  purpose: OtpPurpose;
  codeHash: string;
  attempts: number;
  consumedAt: Date | null;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const emailOtpSchema = new Schema<IEmailOtp>(
  {
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    purpose: {
      type: String,
      enum: ['register', 'login', 'reset_password'],
      required: true,
    },
    codeHash: { type: String, required: true, select: false },
    attempts: { type: Number, default: 0 },
    consumedAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

emailOtpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
emailOtpSchema.index({ email: 1, purpose: 1, createdAt: -1 });

export const EmailOtp = model<IEmailOtp>('EmailOtp', emailOtpSchema);
