import { Schema, model, type Document, type Types } from 'mongoose';

export interface IMembership extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  businessId: Types.ObjectId;
  roleId: Types.ObjectId;
  branchIds: Types.ObjectId[];
  status: 'active' | 'invited' | 'revoked';
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const membershipSchema = new Schema<IMembership>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    roleId: { type: Schema.Types.ObjectId, ref: 'Role', required: true },
    branchIds: [{ type: Schema.Types.ObjectId }],
    status: { type: String, enum: ['active', 'invited', 'revoked'], default: 'active' },
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true },
);

membershipSchema.index({ userId: 1, businessId: 1 }, { unique: true });

export const Membership = model<IMembership>('Membership', membershipSchema);
