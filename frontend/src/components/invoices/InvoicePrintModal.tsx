import { useState } from 'react';
import { Printer } from 'lucide-react';
import { Button, FilterPills, Modal } from '@/components/ui';
import { formatINR } from '@/lib/format';

export interface PrintableInvoice {
  id: string;
  invoiceNo: string;
  invoiceType: string;
  financialYear: string;
  placeOfSupplyCode: string;
  reverseCharge: boolean;
  customerName: string;
  customerGstin: string | null;
  issuedAt: string;
  paymentMode: string;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  cessPaise: number;
  gstPaise: number;
  roundOffPaise: number;
  totalPaise: number;
  paidPaise: number;
  balanceDuePaise: number;
  status: string;
  items: Array<{
    name: string;
    hsn?: string;
    qty: number;
    unitPricePaise: number;
    gstRate: number;
    lineTotalPaise: number;
  }>;
}

type PrintFormat = 'a4' | '80mm' | '58mm';

const TYPE_TITLES: Record<string, string> = {
  tax_invoice: 'TAX INVOICE',
  bill_of_supply: 'BILL OF SUPPLY',
  proforma: 'PROFORMA INVOICE',
  export_invoice: 'EXPORT INVOICE',
  credit_note: 'CREDIT NOTE',
  debit_note: 'DEBIT NOTE',
};

export function InvoicePrintModal({
  open,
  onClose,
  invoice,
  businessName,
  businessGstin,
}: {
  open: boolean;
  onClose: () => void;
  invoice: PrintableInvoice | null;
  businessName: string;
  businessGstin?: string | null;
}) {
  const [format, setFormat] = useState<PrintFormat>('a4');

  if (!invoice) return null;

  const title = TYPE_TITLES[invoice.invoiceType] ?? 'TAX INVOICE';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Print / Download PDF — ${invoice.invoiceNo}`}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
          <Button leftIcon={<Printer className="h-4 w-4" />} onClick={() => window.print()}>
            Print / Save as PDF
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="print:hidden">
          <FilterPills
            value={format}
            onChange={(v) => setFormat(v as PrintFormat)}
            options={[
              { label: 'A4 Purple Tax Invoice', value: 'a4' },
              { label: '80mm Thermal Receipt', value: '80mm' },
              { label: '58mm Compact Thermal', value: '58mm' },
            ]}
          />
        </div>

        {/* Printable Sheet */}
        <div className="flex justify-center rounded-2xl border border-bp-border bg-bp-surface-subtle/50 p-4 overflow-x-auto">
          {format === 'a4' ? (
            <div className="w-full max-w-[680px] rounded-2xl bg-white p-6 text-[#191827] shadow-sm border border-[#EAE7F5] space-y-5">
              <div className="flex items-start justify-between border-b-2 border-[#7C3AED] pb-4">
                <div>
                  <p className="font-display text-xl font-extrabold text-[#7C3AED]">{businessName}</p>
                  <p className="font-mono text-xs text-[#77758A]">
                    {businessGstin ? `GSTIN: ${businessGstin}` : 'Unregistered Supplier'}
                  </p>
                  <p className="text-xs text-[#77758A]">
                    Place of Supply: State Code {invoice.placeOfSupplyCode} · FY {invoice.financialYear}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-display text-base font-extrabold tracking-wide text-[#191827]">
                    {title}
                  </p>
                  <p className="font-mono text-xs font-bold text-[#7C3AED]">{invoice.invoiceNo}</p>
                  <p className="text-xs text-[#77758A]">
                    {new Date(invoice.issuedAt).toLocaleDateString('en-IN')}
                  </p>
                </div>
              </div>

              <div className="flex justify-between text-xs">
                <div>
                  <p className="font-bold text-[#77758A] uppercase text-[10px]">Billed To</p>
                  <p className="font-bold text-sm text-[#191827]">{invoice.customerName}</p>
                  {invoice.customerGstin && (
                    <p className="font-mono text-[#77758A]">GSTIN: {invoice.customerGstin}</p>
                  )}
                </div>
                <div className="text-right">
                  <p className="font-bold text-[#77758A] uppercase text-[10px]">Tax Particulars</p>
                  <p>Reverse Charge: {invoice.reverseCharge ? 'Yes' : 'No'}</p>
                  <p>Status: {invoice.status}</p>
                </div>
              </div>

              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F5F3FF] text-[#5B21B6] text-left">
                    <th className="p-2 rounded-l-lg">Item</th>
                    <th className="p-2">HSN</th>
                    <th className="p-2 text-right">Qty</th>
                    <th className="p-2 text-right">Rate</th>
                    <th className="p-2 text-right">GST</th>
                    <th className="p-2 text-right rounded-r-lg">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAE7F5] tabular-nums">
                  {invoice.items.map((item, idx) => (
                    <tr key={idx}>
                      <td className="p-2 font-medium">{item.name}</td>
                      <td className="p-2 font-mono text-[#77758A]">{item.hsn ?? '—'}</td>
                      <td className="p-2 text-right">{item.qty}</td>
                      <td className="p-2 text-right">{formatINR(item.unitPricePaise)}</td>
                      <td className="p-2 text-right">{item.gstRate}%</td>
                      <td className="p-2 text-right font-semibold">
                        {formatINR(item.lineTotalPaise)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="flex justify-end">
                <div className="w-64 space-y-1 text-xs tabular-nums">
                  <div className="flex justify-between text-[#77758A]">
                    <span>Taxable Value</span>
                    <span>{formatINR(invoice.taxablePaise)}</span>
                  </div>
                  {invoice.igstPaise > 0 ? (
                    <div className="flex justify-between text-[#77758A]">
                      <span>IGST</span>
                      <span>{formatINR(invoice.igstPaise)}</span>
                    </div>
                  ) : (
                    <>
                      <div className="flex justify-between text-[#77758A]">
                        <span>CGST</span>
                        <span>{formatINR(invoice.cgstPaise)}</span>
                      </div>
                      <div className="flex justify-between text-[#77758A]">
                        <span>SGST</span>
                        <span>{formatINR(invoice.sgstPaise)}</span>
                      </div>
                    </>
                  )}
                  {invoice.cessPaise > 0 && (
                    <div className="flex justify-between text-[#77758A]">
                      <span>Cess</span>
                      <span>{formatINR(invoice.cessPaise)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-[#EAE7F5] pt-1.5 font-display text-sm font-extrabold text-[#191827]">
                    <span>Grand Total</span>
                    <span className="text-[#7C3AED]">{formatINR(invoice.totalPaise)}</span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div
              className={`bg-white text-[#191827] font-mono text-[11px] p-3.5 border border-dashed border-[#D6D0EC] space-y-2 ${
                format === '58mm' ? 'w-[220px]' : 'w-[300px]'
              }`}
            >
              <div className="text-center border-b border-dashed border-gray-300 pb-2">
                <p className="font-bold text-xs">{businessName}</p>
                {businessGstin && <p className="text-[10px]">GSTIN: {businessGstin}</p>}
                <p className="font-bold mt-1">{title}</p>
                <p>{invoice.invoiceNo}</p>
                <p className="text-[10px]">
                  {new Date(invoice.issuedAt).toLocaleString('en-IN')}
                </p>
              </div>
              <div className="text-[10px]">
                <p>Cust: {invoice.customerName}</p>
                {invoice.customerGstin && <p>GSTIN: {invoice.customerGstin}</p>}
              </div>
              <div className="border-y border-dashed border-gray-300 py-1.5 space-y-1">
                {invoice.items.map((item, idx) => (
                  <div key={idx} className="flex justify-between gap-1">
                    <span className="truncate">
                      {item.qty}x {item.name}
                    </span>
                    <span className="shrink-0">{formatINR(item.lineTotalPaise)}</span>
                  </div>
                ))}
              </div>
              <div className="space-y-0.5 text-[10px]">
                <div className="flex justify-between">
                  <span>Taxable:</span>
                  <span>{formatINR(invoice.taxablePaise)}</span>
                </div>
                <div className="flex justify-between">
                  <span>GST:</span>
                  <span>{formatINR(invoice.gstPaise)}</span>
                </div>
                <div className="flex justify-between font-bold text-xs pt-1 border-t border-dashed border-gray-300">
                  <span>TOTAL:</span>
                  <span>{formatINR(invoice.totalPaise)}</span>
                </div>
              </div>
              <p className="text-center text-[10px] pt-1">Thank you for your business!</p>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
