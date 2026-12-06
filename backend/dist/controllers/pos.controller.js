import { createHeldCart, deleteHeldCart, finalizeDraftInvoice, listHeldCarts, listInvoices, processPosCheckout, } from '../services/pos.service.js';
export async function posCheckoutController(req, res, next) {
    try {
        const idempotencyHeader = req.headers['idempotency-key'];
        const result = await processPosCheckout({
            businessId: req.tenant.businessId,
            userId: req.auth.userId,
            userPermissions: req.tenant.permissions,
            allowedBranchIds: req.tenant.branchIds,
            input: {
                ...req.body,
                idempotencyKey: req.body.idempotencyKey ?? idempotencyHeader,
            },
        });
        res.status(result.idempotentReplay ? 200 : 201).json({ success: true, data: result });
    }
    catch (err) {
        next(err);
    }
}
export async function listInvoicesController(req, res, next) {
    try {
        const invoices = await listInvoices(req.tenant.businessId, req.tenant.branchIds, {
            search: req.query.search,
            status: req.query.status,
            invoiceType: req.query.invoiceType,
        });
        res.json({ success: true, data: { invoices } });
    }
    catch (err) {
        next(err);
    }
}
export async function finalizeInvoiceController(req, res, next) {
    try {
        const result = await finalizeDraftInvoice(req.tenant.businessId, String(req.params.invoiceId), req.auth.userId, req.tenant.permissions, req.tenant.branchIds);
        res.json({ success: true, data: result });
    }
    catch (err) {
        next(err);
    }
}
export async function listHeldCartsController(req, res, next) {
    try {
        const carts = await listHeldCarts(req.tenant.businessId);
        res.json({ success: true, data: { carts } });
    }
    catch (err) {
        next(err);
    }
}
export async function createHeldCartController(req, res, next) {
    try {
        const cart = await createHeldCart(req.tenant.businessId, req.auth.userId, req.body);
        res.status(201).json({ success: true, data: { cart } });
    }
    catch (err) {
        next(err);
    }
}
export async function deleteHeldCartController(req, res, next) {
    try {
        const result = await deleteHeldCart(req.tenant.businessId, String(req.params.cartId));
        res.json({ success: true, data: result });
    }
    catch (err) {
        next(err);
    }
}
export async function syncOfflineDraftsController(req, res, next) {
    try {
        const drafts = (req.body.drafts ?? []);
        const results = [];
        for (const draft of drafts) {
            try {
                const resCheckout = await processPosCheckout({
                    businessId: req.tenant.businessId,
                    userId: req.auth.userId,
                    userPermissions: req.tenant.permissions,
                    allowedBranchIds: req.tenant.branchIds,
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
            }
            catch (err) {
                results.push({
                    localDraftId: draft.localDraftId,
                    status: 'conflict',
                    error: err instanceof Error ? err.message : 'Sync failed',
                });
            }
        }
        res.json({ success: true, data: { results } });
    }
    catch (err) {
        next(err);
    }
}
