import type { NextFunction, Request, Response } from 'express';
import {
  createHeldCart,
  deleteHeldCart,
  finalizeDraftInvoice,
  listHeldCarts,
  listInvoices,
  processPosCheckout,
} from '../services/pos.service.js';

export async function posCheckoutController(req: Request, res: Response, next: NextFunction) {
  try {
    const idempotencyHeader = req.headers['idempotency-key'] as string | undefined;
    const result = await processPosCheckout({
      businessId: req.tenant!.businessId,
      userId: req.auth!.userId,
      userPermissions: req.tenant!.permissions,
      allowedBranchIds: req.tenant!.branchIds,
      input: {
        ...req.body,
        idempotencyKey: req.body.idempotencyKey ?? idempotencyHeader,
      },
    });
    res.status(result.idempotentReplay ? 200 : 201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function listInvoicesController(req: Request, res: Response, next: NextFunction) {
  try {
    const invoices = await listInvoices(req.tenant!.businessId, req.tenant!.branchIds, {
      search: req.query.search as string | undefined,
      status: req.query.status as string | undefined,
      invoiceType: req.query.invoiceType as string | undefined,
    });
    res.json({ success: true, data: { invoices } });
  } catch (err) {
    next(err);
  }
}

export async function finalizeInvoiceController(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await finalizeDraftInvoice(
      req.tenant!.businessId,
      String(req.params.invoiceId),
      req.auth!.userId,
      req.tenant!.permissions,
      req.tenant!.branchIds,
    );
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function listHeldCartsController(req: Request, res: Response, next: NextFunction) {
  try {
    const carts = await listHeldCarts(req.tenant!.businessId);
    res.json({ success: true, data: { carts } });
  } catch (err) {
    next(err);
  }
}

export async function createHeldCartController(req: Request, res: Response, next: NextFunction) {
  try {
    const cart = await createHeldCart(req.tenant!.businessId, req.auth!.userId, req.body);
    res.status(201).json({ success: true, data: { cart } });
  } catch (err) {
    next(err);
  }
}

export async function deleteHeldCartController(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await deleteHeldCart(req.tenant!.businessId, String(req.params.cartId));
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function syncOfflineDraftsController(req: Request, res: Response, next: NextFunction) {
  try {
    const drafts = (req.body.drafts ?? []) as Array<{
      localDraftId: string;
      idempotencyKey: string;
      branchId?: string;
      customerId?: string | null;
      discountPercent?: number;
      applyRoundOff?: boolean;
      payments?: Array<{ mode: 'Cash' | 'UPI' | 'Card' | 'Bank Transfer'; amountPaise: number }>;
      items: Array<{
        productId: string;
        qty: number;
        unitPricePaise?: number;
        discountPercent?: number;
      }>;
    }>;

    const results = [];
    for (const draft of drafts) {
      try {
        const resCheckout = await processPosCheckout({
          businessId: req.tenant!.businessId,
          userId: req.auth!.userId,
          userPermissions: req.tenant!.permissions,
          allowedBranchIds: req.tenant!.branchIds,
          input: {
            idempotencyKey: draft.idempotencyKey,
            branchId: draft.branchId,
            customerId: draft.customerId ?? null,
            discountPercent: draft.discountPercent ?? 0,
            applyRoundOff: draft.applyRoundOff ?? true,
            finalize: true,
            allowCreditSale: false,
            dueDays: 7,
            payments: draft.payments ?? [],
            items: draft.items.map((i) => ({
              productId: i.productId,
              qty: i.qty,
              unitPricePaise: i.unitPricePaise,
              discountPercent: i.discountPercent ?? 0,
            })),
          },
        });
        results.push({
          localDraftId: draft.localDraftId,
          status: 'synced',
          idempotentReplay: resCheckout.idempotentReplay,
          invoiceNo: resCheckout.invoice.invoiceNo,
        });
      } catch (err) {
        results.push({
          localDraftId: draft.localDraftId,
          status: 'conflict',
          error: err instanceof Error ? err.message : 'Sync failed',
        });
      }
    }

    res.json({ success: true, data: { results } });
  } catch (err) {
    next(err);
  }
}
