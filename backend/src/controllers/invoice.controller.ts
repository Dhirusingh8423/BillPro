import type { NextFunction, Request, Response } from 'express';
import {
  cancelInvoice,
  createGstInvoice,
  createReturnCreditNote,
  recordInvoicePayment,
} from '../services/invoice.service.js';

export async function createGstInvoiceController(req: Request, res: Response, next: NextFunction) {
  try {
    const invoice = await createGstInvoice({
      businessId: req.tenant!.businessId,
      userId: req.auth!.userId,
      input: req.body,
    });
    res.status(201).json({
      success: true,
      data: {
        invoice: {
          id: invoice._id.toString(),
          invoiceNo: invoice.invoiceNo,
          invoiceType: invoice.invoiceType,
          financialYear: invoice.financialYear,
          cgstPaise: invoice.cgstPaise,
          sgstPaise: invoice.sgstPaise,
          igstPaise: invoice.igstPaise,
          cessPaise: invoice.cessPaise,
          gstPaise: invoice.gstPaise,
          totalPaise: invoice.totalPaise,
          status: invoice.status,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function cancelInvoiceController(req: Request, res: Response, next: NextFunction) {
  try {
    const invoice = await cancelInvoice(
      req.tenant!.businessId,
      String(req.params.invoiceId),
      req.auth!.userId,
      req.body.reason,
    );
    res.json({
      success: true,
      data: { id: invoice._id.toString(), status: invoice.status },
    });
  } catch (err) {
    next(err);
  }
}

export async function returnInvoiceController(req: Request, res: Response, next: NextFunction) {
  try {
    const creditNote = await createReturnCreditNote(
      req.tenant!.businessId,
      String(req.params.invoiceId),
      req.auth!.userId,
      req.body,
    );
    res.status(201).json({
      success: true,
      data: {
        creditNote: {
          id: creditNote._id.toString(),
          invoiceNo: creditNote.invoiceNo,
          linkedInvoiceNo: creditNote.linkedInvoiceNo,
          totalPaise: creditNote.totalPaise,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function recordInvoicePaymentController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const invoice = await recordInvoicePayment(
      req.tenant!.businessId,
      String(req.params.invoiceId),
      req.auth!.userId,
      req.body,
    );
    res.json({
      success: true,
      data: {
        id: invoice._id.toString(),
        paidPaise: invoice.paidPaise,
        balanceDuePaise: invoice.balanceDuePaise,
        status: invoice.status,
      },
    });
  } catch (err) {
    next(err);
  }
}
