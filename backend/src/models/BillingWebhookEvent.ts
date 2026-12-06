import { Schema, model, type Document, type Types } from 'mongoose';

export interface IBillingWebhookEvent extends Document {
  _id: Types.ObjectId;
  eventId: string;
  provider: string;
  eventType: string;
  businessId?: Types.ObjectId | null;
  amountPaise: number;
  processedAt: Date;
}

const billingWebhookEventSchema = new Schema<IBillingWebhookEvent>({
  eventId: { type: String, required: true, unique: true, index: true },
  provider: { type: String, required: true, trim: true },
  eventType: { type: String, required: true, trim: true },
  businessId: { type: Schema.Types.ObjectId, ref: 'Business', default: null },
  amountPaise: { type: Number, default: 0 },
  processedAt: { type: Date, default: Date.now },
});

export const BillingWebhookEvent = model<IBillingWebhookEvent>(
  'BillingWebhookEvent',
  billingWebhookEventSchema,
);
