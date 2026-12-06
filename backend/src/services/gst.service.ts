import type { InvoiceType } from '../models/Invoice.js';

export const INDIAN_STATE_CODES: Record<string, string> = {
  '01': 'Jammu & Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '26': 'Dadra & Nagar Haveli and Daman & Diu',
  '27': 'Maharashtra',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman & Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh',
  '38': 'Ladakh',
  '96': 'Other Territory / Export',
};

/**
 * Returns Indian Financial Year short code (e.g. '26-27' for Dec 2026 with April start).
 */
export function getIndianFinancialYearCode(date = new Date(), startMonth = 4): string {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const fyStartYear = month >= startMonth ? year : year - 1;
  const fyEndYear = fyStartYear + 1;
  return `${String(fyStartYear).slice(-2)}-${String(fyEndYear).slice(-2)}`;
}

export function isInterStateSupply(params: {
  supplierStateCode?: string;
  placeOfSupplyCode: string;
  invoiceType: InvoiceType;
}): boolean {
  if (params.invoiceType === 'export_invoice' || params.placeOfSupplyCode === '96') {
    return true;
  }
  if (!params.supplierStateCode) return false;
  return params.supplierStateCode !== params.placeOfSupplyCode;
}

export interface GstLineInput {
  unitPricePaise: number;
  qty: number;
  discountPercent?: number;
  gstRate: number;
  cessRate?: number;
  gstCategory?: 'taxable' | 'exempt' | 'nil_rated' | 'non_gst';
  taxInclusive?: boolean;
  isInterState: boolean;
  invoiceType: InvoiceType;
  compositionScheme?: boolean;
}

export interface GstLineOutput {
  grossPaise: number;
  discountPaise: number;
  taxablePaise: number;
  effectiveGstRate: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  cessPaise: number;
  totalGstPaise: number;
  lineTotalPaise: number;
}

/**
 * Pure integer-paise GST calculation compliant with Indian CGST/SGST/IGST & Cess rules.
 */
export function calculateGstLine(input: GstLineInput): GstLineOutput {
  const grossPaise = input.unitPricePaise * input.qty;
  const discountPaise = Math.round((grossPaise * (input.discountPercent ?? 0)) / 100);
  const netPaise = Math.max(0, grossPaise - discountPaise);

  const isExempt =
    input.invoiceType === 'bill_of_supply' ||
    Boolean(input.compositionScheme) ||
    (input.gstCategory && input.gstCategory !== 'taxable');

  const effectiveGstRate = isExempt ? 0 : input.gstRate;
  const effectiveCessRate = isExempt ? 0 : (input.cessRate ?? 0);
  const combinedRate = effectiveGstRate + effectiveCessRate;

  let taxablePaise = netPaise;
  let gstAmount = 0;
  let cessPaise = 0;

  if (input.taxInclusive && combinedRate > 0) {
    taxablePaise = Math.round((netPaise * 100) / (100 + combinedRate));
    const totalTax = netPaise - taxablePaise;
    if (effectiveCessRate > 0) {
      cessPaise = Math.round((totalTax * effectiveCessRate) / combinedRate);
      gstAmount = totalTax - cessPaise;
    } else {
      gstAmount = totalTax;
    }
  } else if (combinedRate > 0) {
    taxablePaise = netPaise;
    gstAmount = Math.round((taxablePaise * effectiveGstRate) / 100);
    cessPaise =
      effectiveCessRate > 0 ? Math.round((taxablePaise * effectiveCessRate) / 100) : 0;
  }

  let cgstPaise = 0;
  let sgstPaise = 0;
  let igstPaise = 0;

  if (input.isInterState) {
    igstPaise = gstAmount;
  } else {
    cgstPaise = Math.floor(gstAmount / 2);
    sgstPaise = gstAmount - cgstPaise;
  }

  const totalGstPaise = cgstPaise + sgstPaise + igstPaise;
  const lineTotalPaise = taxablePaise + totalGstPaise + cessPaise;

  return {
    grossPaise,
    discountPaise,
    taxablePaise,
    effectiveGstRate,
    cgstPaise,
    sgstPaise,
    igstPaise,
    cessPaise,
    totalGstPaise,
    lineTotalPaise,
  };
}
