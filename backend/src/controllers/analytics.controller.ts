import type { NextFunction, Request, Response } from 'express';
import {
  drillDownAnalytics,
  getComprehensiveAnalytics,
} from '../services/analytics.service.js';

export async function comprehensiveAnalyticsController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const data = await getComprehensiveAnalytics({
      businessId: req.tenant!.businessId,
      branchId: req.query.branchId as string | undefined,
      startDate: req.query.startDate as string | undefined,
      endDate: req.query.endDate as string | undefined,
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function drillDownAnalyticsController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const transactions = await drillDownAnalytics({
      businessId: req.tenant!.businessId,
      dimension: (req.query.dimension as 'branch' | 'cashier' | 'product' | 'customer') ?? 'customer',
      key: String(req.query.key ?? ''),
    });
    res.json({ success: true, data: { transactions } });
  } catch (err) {
    next(err);
  }
}
