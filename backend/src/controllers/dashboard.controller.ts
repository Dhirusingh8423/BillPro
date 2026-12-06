import type { NextFunction, Request, Response } from 'express';
import { getEnv } from '../config/env.js';
import {
  getDashboardSummary,
  listBusinessBranches,
  seedDevBusinessData,
  type DatePreset,
} from '../services/dashboard.service.js';
import { ForbiddenError } from '../utils/errors.js';

export async function listBranchesController(req: Request, res: Response, next: NextFunction) {
  try {
    const branches = await listBusinessBranches(req.tenant!.businessId);
    res.json({ success: true, data: { branches } });
  } catch (err) {
    next(err);
  }
}

export async function getDashboardController(req: Request, res: Response, next: NextFunction) {
  try {
    const preset = (req.query.preset as DatePreset | undefined) ?? 'last_7_days';
    const branchId = req.query.branchId as string | undefined;
    const startDate = req.query.startDate as string | undefined;
    const endDate = req.query.endDate as string | undefined;

    const summary = await getDashboardSummary({
      businessId: req.tenant!.businessId,
      branchId,
      preset,
      startDate,
      endDate,
    });

    res.json({ success: true, data: summary });
  } catch (err) {
    next(err);
  }
}

export async function seedDevDataController(req: Request, res: Response, next: NextFunction) {
  try {
    if (getEnv().NODE_ENV === 'production') {
      throw new ForbiddenError('Development seeding is disabled in production');
    }
    const result = await seedDevBusinessData(req.tenant!.businessId);
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}
