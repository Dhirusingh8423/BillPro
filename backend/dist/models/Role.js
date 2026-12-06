import { Schema, model } from 'mongoose';
const roleSchema = new Schema({
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', default: null, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    slug: { type: String, required: true, lowercase: true, trim: true },
    description: { type: String, trim: true, maxlength: 200 },
    isSystem: { type: Boolean, default: false },
    permissions: [{ type: String, required: true }],
    allowedModules: { type: [String], default: ['*'] },
}, { timestamps: true });
roleSchema.index({ businessId: 1, slug: 1 }, { unique: true });
export const Role = model('Role', roleSchema);
