import { Schema, model } from 'mongoose';
const categorySchema = new Schema({
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    slug: { type: String, required: true, lowercase: true, trim: true },
    description: { type: String, trim: true, maxlength: 200 },
    isActive: { type: Boolean, default: true },
}, { timestamps: true });
categorySchema.index({ businessId: 1, slug: 1 }, { unique: true });
export const Category = model('Category', categorySchema);
