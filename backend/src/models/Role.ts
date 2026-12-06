import { Schema, model, type Document, type Types } from 'mongoose';

export interface IRole extends Document {
  _id: Types.ObjectId;
  businessId: Types.ObjectId | null;
  name: string;
  slug: string;
  description?: string;
  isSystem: boolean;
  permissions: string[];
  allowedModules: string[];
  createdAt: Date;
  updatedAt: Date;
}

const roleSchema = new Schema<IRole>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', default: null, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    slug: { type: String, required: true, lowercase: true, trim: true },
    description: { type: String, trim: true, maxlength: 200 },
    isSystem: { type: Boolean, default: false },
    permissions: [{ type: String, required: true }],
    allowedModules: { type: [String], default: ['*'] },
  },
  { timestamps: true },
);

roleSchema.index({ businessId: 1, slug: 1 }, { unique: true });

export const Role = model<IRole>('Role', roleSchema);
