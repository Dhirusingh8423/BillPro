import { createSubscriptionCheckoutIntent, getSubscriptionContext, processVerifiedBillingWebhook, } from '../services/subscription.service.js';
export async function getSubscriptionController(req, res, next) {
    try {
        const ctx = await getSubscriptionContext(req.tenant.businessId);
        res.json({ success: true, data: ctx });
    }
    catch (err) {
        next(err);
    }
}
export async function createSubscriptionCheckoutController(req, res, next) {
    try {
        const result = await createSubscriptionCheckoutIntent(req.tenant.businessId, req.auth.userId, req.body);
        res.status(201).json({ success: true, data: result });
    }
    catch (err) {
        next(err);
    }
}
export async function billingWebhookController(req, res, next) {
    try {
        const signature = req.headers['x-billpro-signature'];
        const rawBody = JSON.stringify(req.body);
        const result = await processVerifiedBillingWebhook({
            rawBody,
            signature,
            payload: req.body,
        });
        res.json({ success: true, data: result });
    }
    catch (err) {
        next(err);
    }
}
