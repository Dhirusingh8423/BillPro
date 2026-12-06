import { Schema, model, type Document, type Types } from 'mongoose';

export interface IPlatformSetting extends Document {
  _id: Types.ObjectId;
  key: string;
  maintenanceMode: boolean;
  allowNewRegistrations: boolean;
  defaultTrialDays: number;
  supportEmail: string;
  updatedAt: Date;
}

const platformSettingSchema = new Schema<IPlatformSetting>(
  {
    key: { type: String, required: true, unique: true, default: 'global' },
    maintenanceMode: { type: Boolean, default: false },
    allowNewRegistrations: { type: Boolean, default: true },
    defaultTrialDays: { type: Number, default: 14, min: 0 },
    supportEmail: { type: String, default: 'support@billpro.in' },
  },
  { timestamps: true },
);

export const PlatformSetting = model<IPlatformSetting>('PlatformSetting', platformSettingSchema);
