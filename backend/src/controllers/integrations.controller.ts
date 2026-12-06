import type { NextFunction, Request, Response } from 'express';
import type { IntegrationProvider } from '../models/IntegrationConfig.js';
import {
  listIntegrations,
  shareInvoiceViaIntegration,
  upsertIntegration,
} from '../services/integrations.service.js';

export async function listIntegrationsController(req: Request, res: Response, next: NextFunction) {
  try {
    const integrations = await listIntegrations(req.tenant!.businessId);
    res.json({ success: true, data: { integrations } });
  } catch (err) {
    next(err);
  }
}

export async function upsertIntegrationController(req: Request, res: Response, next: NextFunction) {
  try {
    const integration = await upsertIntegration(
      req.tenant!.businessId,
      req.auth!.userId,
      String(req.params.provider) as IntegrationProvider,
      req.body,
    );
    res.json({ success: true, data: { integration } });
  } catch (err) {
    next(err);
  }
}

export async function shareInvoiceController(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await shareInvoiceViaIntegration(
      req.tenant!.businessId,
      req.auth!.userId,
      req.body,
    );
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}
