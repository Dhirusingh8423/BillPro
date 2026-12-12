import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  CreditCard,
  FileText,
  Plus,
  Printer,
  RotateCcw,
  Share2,
} from 'lucide-react';
import {
  Badge,
  Button,
  DataTable,
  Drawer,
  ErrorState,
  FilterPills,
  Input,
  Modal,
  SearchInput,
  Select,
  Switch,
  toast,
  type ColumnDef,
} from '@/components/ui';
import {
  InvoicePrintModal,
  type PrintableInvoice,
} from '@/components/invoices/InvoicePrintModal';
import { api, getApiErrorMessage } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { useAuthStore } from '@/stores/authStore';

interface InvoiceRecord extends PrintableInvoice {
  linkedInvoiceNo: string | null;
  payments: Array<{ mode: string; amountPaise: number; reference?: string }>;
  status: 'Paid' | 'Pending' | 'Overdue' | 'Draft' | 'Cancelled';
}

interface CustomerOption {
  id: string;
  name: string;
  gstin: string;
}

const statusVariant: Record<
  InvoiceRecord['status'],
  'success' | 'warning' | 'danger' | 'default'
> = {
  Paid: 'success',
  Pending: 'warning',
  Overdue: 'danger',
  Draft: 'default',
  Cancelled: 'danger',
};

export function InvoicesPage() {
  const { activeBusinessId, memberships } = useAuthStore();
  const activeBusiness = memberships.find((m) => m.businessId === activeBusinessId);

  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  useEffect(() => {
    const id = setTimeout(() => setDebouncedSearch(search), 350);
    return () => clearTimeout(id);
  }, [search]);
  const [typeFilter, setTypeFilter] = useState('All');
  const [selected, setSelected] = useState<InvoiceRecord | null>(null);
  const [printOpen, setPrintOpen] = useState(false);

  // Create GST Invoice Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newInv, setNewInv] = useState({
    invoiceType: 'tax_invoice',
    customerId: '',
    customerName: 'Walk-in Customer',
    placeOfSupplyCode: '27',
    reverseCharge: false,
    itemName: 'Consulting Service',
    hsn: '998314',
    qty: '1',
    unitPriceRupees: '1000',
    gstRate: '18',
    cessRate: '0',
    taxInclusive: false,
    paidRupees: '1180',
  });

  // Payment Modal
  const [payOpen, setPayOpen] = useState(false);
  const [payForm, setPayForm] = useState({ amountRupees: '', mode: 'UPI' });

  // Cancel Modal
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  const loadInvoices = useCallback(async () => {
    if (!activeBusinessId) return;
    setLoading(true);
    setError(null);
    try {
      const [invRes, custRes] = await Promise.all([
        api.get(`/businesses/${activeBusinessId}/invoices`, {
          params: {
            ...(statusFilter !== 'All' ? { status: statusFilter } : {}),
            ...(typeFilter !== 'All' ? { invoiceType: typeFilter } : {}),
            ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
          },
        }),
        api.get(`/businesses/${activeBusinessId}/customers`),
      ]);
      setInvoices(invRes.data.data.invoices as InvoiceRecord[]);
      setCustomers(custRes.data.data.customers as CustomerOption[]);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load invoices'));
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId, statusFilter, typeFilter, debouncedSearch]);

  useEffect(() => {
    void loadInvoices();
  }, [loadInvoices]);

  const filterOptions = useMemo(() => {
    const counts = invoices.reduce<Record<string, number>>((acc, inv) => {
      acc[inv.status] = (acc[inv.status] ?? 0) + 1;
      return acc;
    }, {});
    return [
      { label: 'All', value: 'All', count: invoices.length },
      { label: 'Paid', value: 'Paid', count: counts.Paid ?? 0 },
      { label: 'Pending', value: 'Pending', count: counts.Pending ?? 0 },
      { label: 'Draft', value: 'Draft', count: counts.Draft ?? 0 },
      { label: 'Cancelled', value: 'Cancelled', count: counts.Cancelled ?? 0 },
    ];
  }, [invoices]);

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusinessId) return;
    try {
      await api.post(`/businesses/${activeBusinessId}/invoices`, {
        invoiceType: newInv.invoiceType,
        customerId: newInv.customerId || null,
        customerName: newInv.customerName,
        placeOfSupplyCode: newInv.placeOfSupplyCode,
        reverseCharge: newInv.reverseCharge,
        paidPaise: Math.round(Number(newInv.paidRupees || 0) * 100),
        items: [
          {
            name: newInv.itemName,
            hsn: newInv.hsn,
            qty: Number(newInv.qty || 1),
            unitPricePaise: Math.round(Number(newInv.unitPriceRupees || 0) * 100),
            gstRate: Number(newInv.gstRate),
            cessRate: Number(newInv.cessRate || 0),
            taxInclusive: newInv.taxInclusive,
          },
        ],
      });
      toast('GST document created', { variant: 'success' });
      setCreateOpen(false);
      await loadInvoices();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const handleFinalizeDraft = async (invoiceId: string) => {
    if (!activeBusinessId) return;
    try {
      await api.post(`/businesses/${activeBusinessId}/invoices/${invoiceId}/finalize`);
      toast('Draft finalized', { variant: 'success' });
      setSelected(null);
      await loadInvoices();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusinessId || !selected) return;
    try {
      await api.post(`/businesses/${activeBusinessId}/invoices/${selected.id}/payments`, {
        amountPaise: Math.round(Number(payForm.amountRupees || 0) * 100),
        mode: payForm.mode,
      });
      toast('Payment recorded', { variant: 'success' });
      setPayOpen(false);
      setSelected(null);
      await loadInvoices();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const handleCancelInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusinessId || !selected) return;
    try {
      await api.post(`/businesses/${activeBusinessId}/invoices/${selected.id}/cancel`, {
        reason: cancelReason,
      });
      toast('Invoice cancelled & stock/balances reversed', { variant: 'info' });
      setCancelOpen(false);
      setCancelReason('');
      setSelected(null);
      await loadInvoices();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const handleFullReturn = async () => {
    if (!activeBusinessId || !selected || selected.items.length === 0) return;
    try {
      const res = await api.post(`/businesses/${activeBusinessId}/invoices/${selected.id}/return`, {
        reason: 'Customer Return',
        items: selected.items.map((i) => ({ name: i.name, qty: i.qty })),
      });
      toast(`Credit Note ${res.data.data.creditNote.invoiceNo} issued`, { variant: 'success' });
      setSelected(null);
      await loadInvoices();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const columns: ColumnDef<InvoiceRecord>[] = [
    {
      key: 'invoiceNo',
      header: 'Invoice # / Type',
      render: (inv) => (
        <div>
          <span className="font-mono text-xs font-bold text-bp-primary">{inv.invoiceNo}</span>
          <p className="text-[11px] capitalize text-bp-text-secondary">
            {inv.invoiceType.replace(/_/g, ' ')} · {new Date(inv.issuedAt).toLocaleDateString('en-IN')}
          </p>
        </div>
      ),
    },
    {
      key: 'customer',
      header: 'Customer / PoS',
      render: (inv) => (
        <div>
          <p className="font-semibold text-bp-text">{inv.customerName}</p>
          <p className="font-mono text-[11px] text-bp-text-secondary">
            {inv.customerGstin ?? 'B2C'} · State {inv.placeOfSupplyCode}
          </p>
        </div>
      ),
    },
    {
      key: 'gst',
      header: 'GST + Cess',
      align: 'right',
      render: (inv) => <span className="text-xs text-bp-text-secondary">{formatINR(inv.gstPaise)}</span>,
    },
    {
      key: 'total',
      header: 'Total',
      align: 'right',
      render: (inv) => <span className="font-display font-bold text-bp-text">{formatINR(inv.totalPaise)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      align: 'center',
      render: (inv) => (
        <Badge variant={statusVariant[inv.status]} dot>
          {inv.status}
        </Badge>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-bp-text">
            GST Invoices &amp; Notes
          </h1>
          <p className="text-sm text-bp-text-secondary">
            Tax Invoices, Bills of Supply, Proforma, Export, Credit/Debit Notes &amp; multi-format printing.
          </p>
        </div>
        <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setCreateOpen(true)}>
          New GST Invoice
        </Button>
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <FilterPills options={filterOptions} value={statusFilter} onChange={setStatusFilter} />
        <div className="flex flex-wrap items-center gap-2.5">
          <Select
            aria-label="Invoice type filter"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            options={[
              { label: 'All Types', value: 'All' },
              { label: 'Tax Invoice', value: 'tax_invoice' },
              { label: 'Bill of Supply', value: 'bill_of_supply' },
              { label: 'Proforma', value: 'proforma' },
              { label: 'Export Invoice', value: 'export_invoice' },
              { label: 'Credit Note', value: 'credit_note' },
              { label: 'Debit Note', value: 'debit_note' },
            ]}
          />
          <div className="w-full sm:w-64">
            <SearchInput
              placeholder="Search invoice #, customer..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClear={() => setSearch('')}
            />
          </div>
        </div>
      </div>

      {error ? (
        <ErrorState description={error} onRetry={() => void loadInvoices()} />
      ) : (
        <DataTable
          data={invoices}
          columns={columns}
          loading={loading}
          keyExtractor={(inv) => inv.id}
          onRowClick={(inv) => setSelected(inv)}
          emptyTitle="No GST documents found"
          emptyDescription="Create a new GST invoice or complete a POS checkout."
          mobileRender={(inv) => (
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <span className="font-mono text-xs font-bold text-bp-primary">{inv.invoiceNo}</span>
                <p className="mt-0.5 truncate text-sm font-semibold text-bp-text">
                  {inv.customerName}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="font-display text-sm font-bold text-bp-text">
                  {formatINR(inv.totalPaise)}
                </p>
                <Badge variant={statusVariant[inv.status]}>{inv.status}</Badge>
              </div>
            </div>
          )}
        />
      )}

      {/* Invoice Details Drawer */}
      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.invoiceNo ?? 'Invoice Details'}
        description={
          selected
            ? `${selected.invoiceType.replace(/_/g, ' ').toUpperCase()} · FY ${selected.financialYear}`
            : undefined
        }
        footer={
          selected && (
            <div className="flex flex-wrap gap-2 w-full justify-end">
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Share2 className="h-3.5 w-3.5" />}
                onClick={() => {
                  void navigator.clipboard?.writeText(
                    `Invoice ${selected.invoiceNo} · Total ${formatINR(selected.totalPaise)} (${selected.status})`,
                  );
                  toast('Invoice summary copied to clipboard', { variant: 'info' });
                }}
              >
                Share
              </Button>
              <Button
                variant="soft"
                size="sm"
                leftIcon={<Printer className="h-3.5 w-3.5" />}
                onClick={() => setPrintOpen(true)}
              >
                Print / PDF
              </Button>
              {selected.status === 'Draft' && (
                <Button
                  size="sm"
                  leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                  onClick={() => void handleFinalizeDraft(selected.id)}
                >
                  Finalize
                </Button>
              )}
            </div>
          )
        }
      >
        {selected && (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-[16px] border border-bp-border bg-bp-surface-subtle/60 p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-bp-primary-light text-bp-primary">
                  <FileText className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-bp-text">{selected.customerName}</p>
                  <p className="font-mono text-xs text-bp-text-secondary">
                    {selected.customerGstin ?? 'B2C'} · PoS {selected.placeOfSupplyCode}
                  </p>
                </div>
              </div>
              <Badge variant={statusVariant[selected.status]} dot>
                {selected.status}
              </Badge>
            </div>

            <div className="space-y-2 rounded-[16px] border border-bp-border p-4 text-xs tabular-nums">
              <div className="flex justify-between text-bp-text-secondary">
                <span>Taxable Value</span>
                <span>{formatINR(selected.taxablePaise)}</span>
              </div>
              {selected.igstPaise > 0 ? (
                <div className="flex justify-between text-bp-text-secondary">
                  <span>IGST</span>
                  <span>{formatINR(selected.igstPaise)}</span>
                </div>
              ) : (
                <>
                  <div className="flex justify-between text-bp-text-secondary">
                    <span>CGST</span>
                    <span>{formatINR(selected.cgstPaise)}</span>
                  </div>
                  <div className="flex justify-between text-bp-text-secondary">
                    <span>SGST</span>
                    <span>{formatINR(selected.sgstPaise)}</span>
                  </div>
                </>
              )}
              {selected.cessPaise > 0 && (
                <div className="flex justify-between text-bp-text-secondary">
                  <span>Cess</span>
                  <span>{formatINR(selected.cessPaise)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-bp-border pt-2 font-display text-sm font-extrabold text-bp-text">
                <span>Grand Total</span>
                <span className="text-bp-primary">{formatINR(selected.totalPaise)}</span>
              </div>
              <div className="flex justify-between text-bp-text-secondary">
                <span>Paid</span>
                <span>{formatINR(selected.paidPaise)}</span>
              </div>
              {selected.balanceDuePaise > 0 && (
                <div className="flex justify-between font-bold text-bp-warning">
                  <span>Balance Due</span>
                  <span>{formatINR(selected.balanceDuePaise)}</span>
                </div>
              )}
            </div>

            {selected.status !== 'Cancelled' && selected.status !== 'Draft' && (
              <div className="flex flex-wrap gap-2">
                {selected.balanceDuePaise > 0 && (
                  <Button
                    size="sm"
                    leftIcon={<CreditCard className="h-3.5 w-3.5" />}
                    onClick={() => {
                      setPayForm({
                        amountRupees: (selected.balanceDuePaise / 100).toFixed(2),
                        mode: 'UPI',
                      });
                      setPayOpen(true);
                    }}
                  >
                    Record Payment
                  </Button>
                )}
                {selected.invoiceType !== 'credit_note' && (
                  <Button
                    variant="outline"
                    size="sm"
                    leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                    onClick={() => void handleFullReturn()}
                  >
                    Issue Credit Note
                  </Button>
                )}
                <Button
                  variant="danger"
                  size="sm"
                  leftIcon={<Ban className="h-3.5 w-3.5" />}
                  onClick={() => setCancelOpen(true)}
                >
                  Cancel Invoice
                </Button>
              </div>
            )}
          </div>
        )}
      </Drawer>

      {/* Create GST Invoice Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create GST Invoice / Note"
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="gst-inv-form">
              Generate Document
            </Button>
          </>
        }
      >
        <form id="gst-inv-form" onSubmit={handleCreateInvoice} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Select
              label="Document Type"
              value={newInv.invoiceType}
              onChange={(e) => setNewInv({ ...newInv, invoiceType: e.target.value })}
              options={[
                { label: 'Tax Invoice', value: 'tax_invoice' },
                { label: 'Bill of Supply', value: 'bill_of_supply' },
                { label: 'Proforma Invoice', value: 'proforma' },
                { label: 'Export Invoice', value: 'export_invoice' },
                { label: 'Credit Note', value: 'credit_note' },
                { label: 'Debit Note', value: 'debit_note' },
              ]}
            />
            <Select
              label="Place of Supply"
              value={newInv.placeOfSupplyCode}
              onChange={(e) => setNewInv({ ...newInv, placeOfSupplyCode: e.target.value })}
              options={[
                { label: '27 — Maharashtra', value: '27' },
                { label: '29 — Karnataka', value: '29' },
                { label: '07 — Delhi', value: '07' },
                { label: '33 — Tamil Nadu', value: '33' },
                { label: '24 — Gujarat', value: '24' },
                { label: '96 — Export / Other', value: '96' },
              ]}
            />
          </div>

          <Select
            label="Customer"
            value={newInv.customerId}
            onChange={(e) => {
              const c = customers.find((x) => x.id === e.target.value);
              setNewInv({
                ...newInv,
                customerId: e.target.value,
                customerName: c?.name ?? 'Walk-in Customer',
              });
            }}
            options={[
              { label: 'Walk-in Customer', value: '' },
              ...customers.map((c) => ({
                label: `${c.name}${c.gstin ? ` (${c.gstin})` : ''}`,
                value: c.id,
              })),
            ]}
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Line Item"
              required
              value={newInv.itemName}
              onChange={(e) => setNewInv({ ...newInv, itemName: e.target.value })}
            />
            <Input
              label="HSN / SAC"
              required
              value={newInv.hsn}
              onChange={(e) => setNewInv({ ...newInv, hsn: e.target.value })}
            />
            <Input
              label="Qty"
              type="number"
              required
              value={newInv.qty}
              onChange={(e) => setNewInv({ ...newInv, qty: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Input
              label="Rate (₹)"
              type="number"
              step="0.01"
              required
              value={newInv.unitPriceRupees}
              onChange={(e) => setNewInv({ ...newInv, unitPriceRupees: e.target.value })}
            />
            <Select
              label="GST %"
              value={newInv.gstRate}
              onChange={(e) => setNewInv({ ...newInv, gstRate: e.target.value })}
              options={[
                { label: '0%', value: '0' },
                { label: '5%', value: '5' },
                { label: '12%', value: '12' },
                { label: '18%', value: '18' },
                { label: '28%', value: '28' },
              ]}
            />
            <Input
              label="Cess %"
              type="number"
              value={newInv.cessRate}
              onChange={(e) => setNewInv({ ...newInv, cessRate: e.target.value })}
            />
            <Input
              label="Paid (₹)"
              type="number"
              step="0.01"
              value={newInv.paidRupees}
              onChange={(e) => setNewInv({ ...newInv, paidRupees: e.target.value })}
            />
          </div>

          <div className="flex flex-wrap gap-5 pt-1">
            <Switch
              checked={newInv.taxInclusive}
              onChange={(v) => setNewInv({ ...newInv, taxInclusive: v })}
              label="Tax-inclusive rate"
            />
            <Switch
              checked={newInv.reverseCharge}
              onChange={(v) => setNewInv({ ...newInv, reverseCharge: v })}
              label="Reverse Charge (RCM)"
            />
          </div>
        </form>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={payOpen}
        onClose={() => setPayOpen(false)}
        title="Record Invoice Payment"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPayOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="rec-pay-form">
              Save Payment
            </Button>
          </>
        }
      >
        <form id="rec-pay-form" onSubmit={handleRecordPayment} className="space-y-4">
          <Input
            label="Amount (₹)"
            type="number"
            step="0.01"
            required
            value={payForm.amountRupees}
            onChange={(e) => setPayForm({ ...payForm, amountRupees: e.target.value })}
          />
          <Select
            label="Payment Mode"
            value={payForm.mode}
            onChange={(e) => setPayForm({ ...payForm, mode: e.target.value })}
            options={[
              { label: 'UPI', value: 'UPI' },
              { label: 'Cash', value: 'Cash' },
              { label: 'Card', value: 'Card' },
              { label: 'Bank Transfer', value: 'Bank Transfer' },
            ]}
          />
        </form>
      </Modal>

      {/* Cancel Invoice Modal */}
      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel Invoice"
        description="Reverses stock quantities and customer outstanding balance."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCancelOpen(false)}>
              Keep Invoice
            </Button>
            <Button variant="danger" type="submit" form="cancel-inv-form">
              Confirm Cancellation
            </Button>
          </>
        }
      >
        <form id="cancel-inv-form" onSubmit={handleCancelInvoice} className="space-y-3">
          <Input
            label="Cancellation Reason"
            required
            placeholder="e.g. Customer cancelled order"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
          />
        </form>
      </Modal>

      {/* Multi-Template Print / PDF Modal */}
      <InvoicePrintModal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        invoice={selected}
        businessName={activeBusiness?.businessName ?? 'BILLPRO'}
        businessGstin={activeBusiness?.gstin}
      />
    </div>
  );
}
