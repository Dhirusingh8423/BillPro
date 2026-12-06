import { Schema, model } from 'mongoose';
const membershipSchema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    roleId: { type: Schema.Types.ObjectId, ref: 'Role', required: true },
    branchIds: [{ type: Schema.Types.ObjectId }],
    status: { type: String, enum: ['active', 'invited', 'revoked'], default: 'active' },
    isDefault: { type: Boolean, default: false },
}, { timestamps: true });
membershipSchema.index({ userId: 1, businessId: 1 }, { unique: true });
export const Membership = model('Membership', membershipSchema);
