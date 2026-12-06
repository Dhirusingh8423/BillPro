import type { NextFunction, Request, Response } from 'express';
import {
  createSubscriptionCheckoutIntent,
  getSubscriptionContext,
  processVerifiedBillingWebhook,
} from '../services/subscription.service.js';

export async function getSubscriptionController(req: Request, res: Response, next: NextFunction) {
  try {
    const ctx = await getSubscriptionContext(req.tenant!.businessId);
    res.json({ success: true, data: ctx });
  } catch (err) {
    next(err);
  }
}

export async function createSubscriptionCheckoutController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const result = await createSubscriptionCheckoutIntent(
      req.tenant!.businessId,
      req.auth!.userId,
      req.body,
    );
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function billingWebhookController(req: Request, res: Response, next: NextFunction) {
  try {
    const signature = req.headers['x-billpro-signature'] as string | undefined;
    const rawBody = JSON.stringify(req.body);
    const result = await processVerifiedBillingWebhook({
      rawBody,
      signature,
      payload: req.body,
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}
