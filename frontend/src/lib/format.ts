const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const inrWholeFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/**
 * Formats integer paise into Indian Rupee currency string (e.g. 125050 -> ₹1,250.50).
 * Avoids floating-point arithmetic for monetary values by splitting integer paise.
 */
export function formatINR(paise: number, options?: { hideDecimalsIfWhole?: boolean }): string {
  const safePaise = Math.round(paise);
  if (options?.hideDecimalsIfWhole && safePaise % 100 === 0) {
    return inrWholeFormatter.format(safePaise / 100);
  }
  return inrFormatter.format(safePaise / 100);
}

/**
 * Formats integer paise into compact Indian notation (K / L / Cr).
 */
export function formatCompactINR(paise: number): string {
  const rupees = Math.round(paise) / 100;
  const abs = Math.abs(rupees);
  const sign = rupees < 0 ? '-' : '';
  if (abs >= 1_00_00_000) return `${sign}₹${(abs / 1_00_00_000).toFixed(2)} Cr`;
  if (abs >= 1_00_000) return `${sign}₹${(abs / 1_00_000).toFixed(2)} L`;
  if (abs >= 1_000) return `${sign}₹${(abs / 1_000).toFixed(1)}K`;
  return inrWholeFormatter.format(rupees);
}
