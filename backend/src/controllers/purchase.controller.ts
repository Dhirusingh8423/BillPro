import type { NextFunction, Request, Response } from 'express';
import {
  confirmGoodsReceipt,
  createPurchase,
  createPurchaseReturn,
  getPurchaseAnalytics,
  listPurchases,
  recordSupplierPayment,
} from '../services/purchase.service.js';

export async function listPurchasesController(req: Request, res: Response, next: NextFunction) {
  try {
    const purchases = await listPurchases(req.tenant!.businessId, {
      search: req.query.search as string | undefined,
      purchaseType: req.query.purchaseType as string | undefined,
    });
    res.json({ success: true, data: { purchases } });
  } catch (err) {
    next(err);
  }
}

export async function createPurchaseController(req: Request, res: Response, next: NextFunction) {
  try {
    const purchase = await createPurchase({
      businessId: req.tenant!.businessId,
      userId: req.auth!.userId,
      input: req.body,
    });
    res.status(201).json({
      success: true,
      data: {
        purchase: {
          id: purchase._id.toString(),
          purchaseNo: purchase.purchaseNo,
          purchaseType: purchase.purchaseType,
          goodsReceiptConfirmed: purchase.goodsReceiptConfirmed,
          totalPaise: purchase.totalPaise,
          balanceDuePaise: purchase.balanceDuePaise,
          status: purchase.status,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function receivePurchaseController(req: Request, res: Response, next: NextFunction) {
  try {
    const purchase = await confirmGoodsReceipt(
      req.tenant!.businessId,
      String(req.params.purchaseId),
      req.auth!.userId,
      req.body,
    );
    res.json({
      success: true,
      data: { id: purchase._id.toString(), status: purchase.status, goodsReceiptConfirmed: true },
    });
  } catch (err) {
    next(err);
  }
}

export async function returnPurchaseController(req: Request, res: Response, next: NextFunction) {
  try {
    const ret = await createPurchaseReturn(
      req.tenant!.businessId,
      String(req.params.purchaseId),
      req.auth!.userId,
      req.body,
    );
    res.status(201).json({
      success: true,
      data: {
        purchaseReturn: {
          id: ret._id.toString(),
          purchaseNo: ret.purchaseNo,
          totalPaise: ret.totalPaise,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function recordSupplierPaymentController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const purchase = await recordSupplierPayment(
      req.tenant!.businessId,
      String(req.params.purchaseId),
      req.auth!.userId,
      req.body,
    );
    res.json({
      success: true,
      data: {
        id: purchase._id.toString(),
        paidPaise: purchase.paidPaise,
        balanceDuePaise: purchase.balanceDuePaise,
        status: purchase.status,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function purchaseAnalyticsController(req: Request, res: Response, next: NextFunction) {
  try {
    const analytics = await getPurchaseAnalytics(req.tenant!.businessId);
    res.json({ success: true, data: analytics });
  } catch (err) {
    next(err);
  }
}
