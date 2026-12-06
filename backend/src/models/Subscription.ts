import { Schema, model, type Document, type Types } from 'mongoose';
import type { PlanSlug } from './SubscriptionPlan.js';

export interface ISubscriptionHistoryItem {
  event: string;
  planSlug: PlanSlug;
  billingCycle: 'monthly' | 'annual';
  amountPaise: number;
  date: Date;
  note?: string;
}

export interface ISubscription extends Document {
  _id: Types.ObjectId;
  businessId: Types.ObjectId;
  planSlug: PlanSlug;
  billingCycle: 'monthly' | 'annual';
  status: 'trialing' | 'active' | 'past_due' | 'cancelled' | 'suspended';
  trialEndsAt?: Date | null;
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
  amountPaise: number;
  pendingCheckout?: {
    intentId: string;
    planSlug: PlanSlug;
    billingCycle: 'monthly' | 'annual';
    amountPaise: number;
    createdAt: Date;
  } | null;
  history: ISubscriptionHistoryItem[];
  createdAt: Date;
  updatedAt: Date;
}

const subscriptionSchema = new Schema<ISubscription>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, unique: true },
    planSlug: {
      type: String,
      enum: ['free', 'starter', 'professional', 'enterprise'],
      default: 'free',
    },
    billingCycle: { type: String, enum: ['monthly', 'annual'], default: 'monthly' },
    status: {
      type: String,
      enum: ['trialing', 'active', 'past_due', 'cancelled', 'suspended'],
      default: 'trialing',
    },
    trialEndsAt: { type: Date, default: null },
    currentPeriodStart: { type: Date, required: true },
    currentPeriodEnd: { type: Date, required: true },
    amountPaise: { type: Number, default: 0, min: 0 },
    pendingCheckout: {
      intentId: String,
      planSlug: String,
      billingCycle: String,
      amountPaise: Number,
      createdAt: Date,
    },
    history: [
      {
        event: { type: String, required: true },
        planSlug: { type: String, required: true },
        billingCycle: { type: String, required: true },
        amountPaise: { type: Number, required: true },
        date: { type: Date, required: true },
        note: { type: String },
      },
    ],
  },
  { timestamps: true },
);

export const Subscription = model<ISubscription>('Subscription', subscriptionSchema);
