import { Schema, model } from 'mongoose';
const billingWebhookEventSchema = new Schema({
    eventId: { type: String, required: true, unique: true, index: true },
    provider: { type: String, required: true, trim: true },
    eventType: { type: String, required: true, trim: true },
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', default: null },
    amountPaise: { type: Number, default: 0 },
    processedAt: { type: Date, default: Date.now },
});
export const BillingWebhookEvent = model('BillingWebhookEvent', billingWebhookEventSchema);
