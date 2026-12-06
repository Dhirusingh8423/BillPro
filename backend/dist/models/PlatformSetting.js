import { Schema, model } from 'mongoose';
const platformSettingSchema = new Schema({
    key: { type: String, required: true, unique: true, default: 'global' },
    maintenanceMode: { type: Boolean, default: false },
    allowNewRegistrations: { type: Boolean, default: true },
    defaultTrialDays: { type: Number, default: 14, min: 0 },
    supportEmail: { type: String, default: 'support@billpro.in' },
}, { timestamps: true });
export const PlatformSetting = model('PlatformSetting', platformSettingSchema);
