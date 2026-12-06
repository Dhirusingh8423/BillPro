import { Schema, model, type Document, type Types } from 'mongoose';

export type PlanSlug = 'free' | 'starter' | 'professional' | 'enterprise';

export interface ISubscriptionPlan extends Document {
  _id: Types.ObjectId;
  slug: PlanSlug;
  name: string;
  monthlyPricePaise: number;
  annualPricePaise: number;
  trialDays: number;
  limits: {
    maxBranches: number;
    maxEmployees: number;
    maxProducts: number;
    maxInvoicesPerMonth: number;
  };
  features: {
    pos: boolean;
    gstReports: boolean;
    inventory: boolean;
    accounting: boolean;
    multiBranch: boolean;
    apiAccess: boolean;
  };
  isActive: boolean;
}

const subscriptionPlanSchema = new Schema<ISubscriptionPlan>(
  {
    slug: {
      type: String,
      enum: ['free', 'starter', 'professional', 'enterprise'],
      required: true,
      unique: true,
    },
    name: { type: String, required: true, trim: true },
    monthlyPricePaise: { type: Number, required: true, min: 0 },
    annualPricePaise: { type: Number, required: true, min: 0 },
    trialDays: { type: Number, default: 14, min: 0 },
    limits: {
      maxBranches: { type: Number, required: true },
      maxEmployees: { type: Number, required: true },
      maxProducts: { type: Number, required: true },
      maxInvoicesPerMonth: { type: Number, required: true },
    },
    features: {
      pos: { type: Boolean, default: true },
      gstReports: { type: Boolean, default: true },
      inventory: { type: Boolean, default: true },
      accounting: { type: Boolean, default: false },
      multiBranch: { type: Boolean, default: false },
      apiAccess: { type: Boolean, default: false },
    },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export const SubscriptionPlan = model<ISubscriptionPlan>(
  'SubscriptionPlan',
  subscriptionPlanSchema,
);
