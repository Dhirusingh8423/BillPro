import type { NextFunction, Request, Response } from 'express';
import {
  checkoutKot,
  createKot,
  createServiceRecord,
  createTable,
  listKots,
  listServiceRecords,
  listTables,
  listWholesalePriceRules,
  updateKotStatus,
  updateServiceRecordStatus,
  updateTableReservation,
  upsertWholesalePriceRule,
} from '../services/industry.service.js';

export async function listTablesController(req: Request, res: Response, next: NextFunction) {
  try {
    const tables = await listTables(req.tenant!.businessId);
    res.json({ success: true, data: { tables } });
  } catch (err) {
    next(err);
  }
}

export async function createTableController(req: Request, res: Response, next: NextFunction) {
  try {
    const table = await createTable(req.tenant!.businessId, req.body);
    res.status(201).json({ success: true, data: { table } });
  } catch (err) {
    next(err);
  }
}

export async function updateTableController(req: Request, res: Response, next: NextFunction) {
  try {
    const table = await updateTableReservation(
      req.tenant!.businessId,
      String(req.params.tableId),
      req.body,
    );
    res.json({ success: true, data: { table } });
  } catch (err) {
    next(err);
  }
}

export async function listKotsController(req: Request, res: Response, next: NextFunction) {
  try {
    const kots = await listKots(req.tenant!.businessId);
    res.json({ success: true, data: { kots } });
  } catch (err) {
    next(err);
  }
}

export async function createKotController(req: Request, res: Response, next: NextFunction) {
  try {
    const kot = await createKot(req.tenant!.businessId, req.auth!.userId, req.body);
    res.status(201).json({ success: true, data: { kot } });
  } catch (err) {
    next(err);
  }
}

export async function updateKotStatusController(req: Request, res: Response, next: NextFunction) {
  try {
    const kot = await updateKotStatus(
      req.tenant!.businessId,
      String(req.params.kotId),
      req.body.status,
    );
    res.json({ success: true, data: { kot } });
  } catch (err) {
    next(err);
  }
}

export async function checkoutKotController(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await checkoutKot({
      businessId: req.tenant!.businessId,
      kotId: String(req.params.kotId),
      userId: req.auth!.userId,
      userPermissions: req.tenant!.permissions,
      allowedBranchIds: req.tenant!.branchIds,
      paymentMode: req.body.paymentMode ?? 'UPI',
    });
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function listServiceRecordsController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const records = await listServiceRecords(req.tenant!.businessId);
    res.json({ success: true, data: { records } });
  } catch (err) {
    next(err);
  }
}

export async function createServiceRecordController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const record = await createServiceRecord(req.tenant!.businessId, req.auth!.userId, req.body);
    res.status(201).json({ success: true, data: { record } });
  } catch (err) {
    next(err);
  }
}

export async function updateServiceRecordController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const record = await updateServiceRecordStatus(
      req.tenant!.businessId,
      String(req.params.recordId),
      req.body.status,
    );
    res.json({ success: true, data: { record } });
  } catch (err) {
    next(err);
  }
}

export async function listWholesalePricingController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const rules = await listWholesalePriceRules(req.tenant!.businessId);
    res.json({ success: true, data: { rules } });
  } catch (err) {
    next(err);
  }
}

export async function upsertWholesalePricingController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const rule = await upsertWholesalePriceRule(req.tenant!.businessId, req.body);
    res.status(201).json({ success: true, data: { rule } });
  } catch (err) {
    next(err);
  }
}
