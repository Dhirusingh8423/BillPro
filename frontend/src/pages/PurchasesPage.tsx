import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  IndianRupee,
  PackageCheck,
  Plus,
  RotateCcw,
  ShoppingCart,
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
  StatCard,
  StatCardSkeleton,
  Switch,
  toast,
  type ColumnDef,
} from '@/components/ui';
import { api, getApiErrorMessage } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { useAuthStore } from '@/stores/authStore';

interface PurchaseRecord {
  id: string;
  purchaseNo: string;
  purchaseType: 'purchase_order' | 'purchase_bill' | 'grn' | 'purchase_return';
  supplierName: string;
  supplierInvoiceNo: string;
  goodsReceiptConfirmed: boolean;
  issuedAt: string;
  taxablePaise: number;
  gstPaise: number;
  totalPaise: number;
  paidPaise: number;
  balanceDuePaise: number;
  status: string;
  items: Array<{
    productId: string;
    name: string;
    qty: number;
    damagedQty: number;
    unitCostPaise: number;
    lineTotalPaise: number;
  }>;
}

interface PurchaseAnalytics {
  summary: {
    totalPurchasedPaise: number;
    totalInputGstPaise: number;
    totalPayablesPaise: number;
    ordersCount: number;
  };
  supplierBreakdown: Array<{
    supplierId: string;
    supplierName: string;
    totalPaise: number;
    payablePaise: number;
    ordersCount: number;
  }>;
}

interface SelectOpt {
  id: string;
  name: string;
}

export function PurchasesPage() {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const [tab, setTab] = useState<'list' | 'analytics'>('list');
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [analytics, setAnalytics] = useState<PurchaseAnalytics | null>(null);
  const [suppliers, setSuppliers] = useState<SelectOpt[]>([]);
  const [products, setProducts] = useState<SelectOpt[]>([]);
  const [warehouses, setWarehouses] = useState<SelectOpt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [typeFilter, setTypeFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const id = setTimeout(() => setDebouncedSearch(search), 350);
    return () => clearTimeout(id);
  }, [search]);
  const [selected, setSelected] = useState<PurchaseRecord | null>(null);

  // Create Purchase Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    purchaseType: 'purchase_bill',
    supplierId: '',
    warehouseId: '',
    supplierInvoiceNo: '',
    discountPercent: '0',
    confirmGoodsReceipt: true,
    productId: '',
    qty: '10',
    damagedQty: '0',
    unitCostRupees: '500',
    gstRate: '18',
    paidRupees: '0',
  });

  // Payment Modal
  const [payOpen, setPayOpen] = useState(false);
  const [payForm, setPayForm] = useState({ amountRupees: '', mode: 'Bank Transfer' });

  const loadData = useCallback(async () => {
    if (!activeBusinessId) return;
    setLoading(true);
    setError(null);
    try {
      const [purRes, anaRes, supRes, prodRes, whRes] = await Promise.all([
        api.get(`/businesses/${activeBusinessId}/purchases`, {
          params: {
            ...(typeFilter !== 'All' ? { purchaseType: typeFilter } : {}),
            ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
          },
        }),
        api.get(`/businesses/${activeBusinessId}/purchases/analytics`),
        api.get(`/businesses/${activeBusinessId}/suppliers`),
        api.get(`/businesses/${activeBusinessId}/products`),
        api.get(`/businesses/${activeBusinessId}/warehouses`),
      ]);
      setPurchases(purRes.data.data.purchases);
      setAnalytics(anaRes.data.data);
      const supList = supRes.data.data.suppliers as SelectOpt[];
      const prodList = prodRes.data.data.products as SelectOpt[];
      const whList = whRes.data.data.warehouses as SelectOpt[];
      setSuppliers(supList);
      setProducts(prodList);
      setWarehouses(whList);
      setForm((prev) => ({
        ...prev,
        supplierId: prev.supplierId || supList[0]?.id || '',
        productId: prev.productId || prodList[0]?.id || '',
        warehouseId: prev.warehouseId || whList[0]?.id || '',
      }));
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load purchases'));
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId, typeFilter, debouncedSearch]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreatePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusinessId) return;
    try {
      await api.post(`/businesses/${activeBusinessId}/purchases`, {
        purchaseType: form.purchaseType,
        supplierId: form.supplierId,
        warehouseId: form.warehouseId || undefined,
        supplierInvoiceNo: form.supplierInvoiceNo || undefined,
        discountPercent: Number(form.discountPercent || 0),
        confirmGoodsReceipt: form.confirmGoodsReceipt,
        paidPaise: Math.round(Number(form.paidRupees || 0) * 100),
        items: [
          {
            productId: form.productId,
            qty: Number(form.qty || 1),
            damagedQty: Number(form.damagedQty || 0),
            unitCostPaise: Math.round(Number(form.unitCostRupees || 0) * 100),
            gstRate: Number(form.gstRate),
          },
        ],
      });
      toast('Purchase recorded', { variant: 'success' });
      setCreateOpen(false);
      await loadData();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const handleConfirmGRN = async (purchaseId: string) => {
    if (!activeBusinessId) return;
    try {
      await api.post(`/businesses/${activeBusinessId}/purchases/${purchaseId}/receive`, {});
      toast('Goods receipt confirmed & stock updated', { variant: 'success' });
      setSelected(null);
      await loadData();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusinessId || !selected) return;
    try {
      await api.post(`/businesses/${activeBusinessId}/purchases/${selected.id}/payments`, {
        amountPaise: Math.round(Number(payForm.amountRupees || 0) * 100),
        mode: payForm.mode,
      });
      toast('Supplier payment recorded', { variant: 'success' });
      setPayOpen(false);
      setSelected(null);
      await loadData();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const handleReturnPurchase = async () => {
    if (!activeBusinessId || !selected || selected.items.length === 0) return;
    try {
      await api.post(`/businesses/${activeBusinessId}/purchases/${selected.id}/return`, {
        reason: 'Supplier Return',
        items: selected.items.map((i) => ({ productId: i.productId, qty: 1 })),
      });
      toast('Purchase return recorded & stock adjusted', { variant: 'success' });
      setSelected(null);
      await loadData();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const columns: ColumnDef<PurchaseRecord>[] = [
    {
      key: 'no',
      header: 'Purchase #',
      render: (p) => (
        <div>
          <span className="font-mono text-xs font-bold text-bp-primary">{p.purchaseNo}</span>
          <p className="text-[11px] capitalize text-bp-text-secondary">
            {p.purchaseType.replace('_', ' ')} · {new Date(p.issuedAt).toLocaleDateString('en-IN')}
          </p>
        </div>
      ),
    },
    {
      key: 'supplier',
      header: 'Supplier / Ref',
      render: (p) => (
        <div>
          <p className="font-semibold text-bp-text">{p.supplierName}</p>
          <p className="text-[11px] text-bp-text-secondary">
            {p.supplierInvoiceNo || 'No vendor bill #'}
          </p>
        </div>
      ),
    },
    {
      key: 'grn',
      header: 'GRN',
      render: (p) => (
        <Badge variant={p.goodsReceiptConfirmed ? 'success' : 'warning'}>
          {p.goodsReceiptConfirmed ? 'Received' : 'Pending GRN'}
        </Badge>
      ),
    },
    {
      key: 'total',
      header: 'Total / Due',
      align: 'right',
      render: (p) => (
        <div>
          <p className="font-display font-bold text-bp-text">{formatINR(p.totalPaise)}</p>
          {p.balanceDuePaise > 0 && (
            <p className="text-[11px] text-bp-warning">Due {formatINR(p.balanceDuePaise)}</p>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      align: 'center',
      render: (p) => (
        <Badge
          variant={
            p.status === 'Paid' ? 'success' : p.status === 'Partial' ? 'warning' : 'primary'
          }
        >
          {p.status}
        </Badge>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-bp-text">
            Purchases &amp; Payables
          </h1>
          <p className="text-sm text-bp-text-secondary">
            Purchase orders, bills, GRNs, weighted-average costing, returns, and supplier payables.
          </p>
        </div>
        <Button
          leftIcon={<Plus className="h-4 w-4" />}
          disabled={suppliers.length === 0 || products.length === 0}
          onClick={() => setCreateOpen(true)}
        >
          New Purchase
        </Button>
      </div>

      {loading || !analytics ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard
            title="Total Purchased"
            value={formatINR(analytics.summary.totalPurchasedPaise)}
            icon={<ShoppingCart className="h-4 w-4" />}
            subtitle={`${analytics.summary.ordersCount} purchase documents`}
          />
          <StatCard
            title="Input GST Credit"
            value={formatINR(analytics.summary.totalInputGstPaise)}
            icon={<IndianRupee className="h-4 w-4" />}
            subtitle="Eligible input tax"
          />
          <StatCard
            title="Total Supplier Payables"
            value={formatINR(analytics.summary.totalPayablesPaise)}
            icon={<PackageCheck className="h-4 w-4" />}
            subtitle="Outstanding vendor dues"
          />
        </div>
      )}

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <FilterPills
          value={tab}
          onChange={(v) => setTab(v as 'list' | 'analytics')}
          options={[
            { label: 'Purchases & GRNs', value: 'list', count: purchases.length },
            { label: 'Supplier Payables Report', value: 'analytics' },
          ]}
        />
        {tab === 'list' && (
          <div className="flex flex-wrap items-center gap-2.5">
            <Select
              aria-label="Purchase type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              options={[
                { label: 'All Types', value: 'All' },
                { label: 'Purchase Bill', value: 'purchase_bill' },
                { label: 'Purchase Order', value: 'purchase_order' },
                { label: 'GRN', value: 'grn' },
                { label: 'Purchase Return', value: 'purchase_return' },
              ]}
            />
            <div className="w-full sm:w-64">
              <SearchInput
                placeholder="Search PO/bill #, supplier..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onClear={() => setSearch('')}
              />
            </div>
          </div>
        )}
      </div>

      {error ? (
        <ErrorState description={error} onRetry={() => void loadData()} />
      ) : tab === 'list' ? (
        <DataTable
          data={purchases}
          columns={columns}
          loading={loading}
          keyExtractor={(p) => p.id}
          onRowClick={(p) => setSelected(p)}
          emptyTitle="No purchases recorded"
          emptyDescription="Create a supplier and product first, then record a Purchase Order or Bill."
        />
      ) : (
        <DataTable
          data={analytics?.supplierBreakdown ?? []}
          keyExtractor={(s) => s.supplierId}
          emptyTitle="No supplier analytics yet"
          emptyDescription="Supplier purchase volumes and payables appear here."
          columns={[
            {
              key: 'name',
              header: 'Supplier',
              render: (s) => <span className="font-semibold text-bp-text">{s.supplierName}</span>,
            },
            {
              key: 'orders',
              header: 'Orders',
              align: 'right',
              render: (s) => <span>{s.ordersCount}</span>,
            },
            {
              key: 'total',
              header: 'Total Purchased',
              align: 'right',
              render: (s) => (
                <span className="font-display font-bold">{formatINR(s.totalPaise)}</span>
              ),
            },
            {
              key: 'payable',
              header: 'Outstanding Payable',
              align: 'right',
              render: (s) =>
                s.payablePaise > 0 ? (
                  <Badge variant="warning">{formatINR(s.payablePaise)}</Badge>
                ) : (
                  <span className="text-xs font-semibold text-bp-success">Settled</span>
                ),
            },
          ]}
        />
      )}

      {/* Purchase Detail Drawer */}
      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.purchaseNo ?? 'Purchase Details'}
        description={selected?.supplierName}
      >
        {selected && (
          <div className="space-y-4">
            <div className="rounded-[16px] border border-bp-border p-4 space-y-2 text-xs tabular-nums">
              <div className="flex justify-between text-bp-text-secondary">
                <span>Taxable Amount</span>
                <span>{formatINR(selected.taxablePaise)}</span>
              </div>
              <div className="flex justify-between text-bp-text-secondary">
                <span>Input GST</span>
                <span>{formatINR(selected.gstPaise)}</span>
              </div>
              <div className="flex justify-between border-t border-bp-border pt-2 font-display text-sm font-extrabold text-bp-text">
                <span>Bill Total</span>
                <span className="text-bp-primary">{formatINR(selected.totalPaise)}</span>
              </div>
              <div className="flex justify-between text-bp-text-secondary">
                <span>Paid</span>
                <span>{formatINR(selected.paidPaise)}</span>
              </div>
              {selected.balanceDuePaise > 0 && (
                <div className="flex justify-between font-bold text-bp-warning">
                  <span>Payable Due</span>
                  <span>{formatINR(selected.balanceDuePaise)}</span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {!selected.goodsReceiptConfirmed && (
                <Button
                  size="sm"
                  leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                  onClick={() => void handleConfirmGRN(selected.id)}
                >
                  Confirm Goods Receipt (GRN)
                </Button>
              )}
              {selected.goodsReceiptConfirmed && selected.balanceDuePaise > 0 && (
                <Button
                  size="sm"
                  leftIcon={<CreditCard className="h-3.5 w-3.5" />}
                  onClick={() => {
                    setPayForm({
                      amountRupees: (selected.balanceDuePaise / 100).toFixed(2),
                      mode: 'Bank Transfer',
                    });
                    setPayOpen(true);
                  }}
                >
                  Record Payment
                </Button>
              )}
              {selected.goodsReceiptConfirmed && selected.purchaseType !== 'purchase_return' && (
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                  onClick={() => void handleReturnPurchase()}
                >
                  Return 1 Unit
                </Button>
              )}
            </div>
          </div>
        )}
      </Drawer>

      {/* New Purchase Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New Purchase Order / Bill"
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="new-pur-form">
              Save Purchase
            </Button>
          </>
        }
      >
        <form id="new-pur-form" onSubmit={handleCreatePurchase} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Select
              label="Document Type"
              value={form.purchaseType}
              onChange={(e) => setForm({ ...form, purchaseType: e.target.value })}
              options={[
                { label: 'Purchase Bill', value: 'purchase_bill' },
                { label: 'Purchase Order', value: 'purchase_order' },
                { label: 'Goods Received Note (GRN)', value: 'grn' },
              ]}
            />
            <Select
              label="Supplier"
              value={form.supplierId}
              onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
              options={suppliers.map((s) => ({ label: s.name, value: s.id }))}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Select
              label="Receiving Warehouse"
              value={form.warehouseId}
              onChange={(e) => setForm({ ...form, warehouseId: e.target.value })}
              options={warehouses.map((w) => ({ label: w.name, value: w.id }))}
            />
            <Input
              label="Supplier Invoice #"
              value={form.supplierInvoiceNo}
              onChange={(e) => setForm({ ...form, supplierInvoiceNo: e.target.value })}
            />
          </div>
          <Select
            label="Product"
            value={form.productId}
            onChange={(e) => setForm({ ...form, productId: e.target.value })}
            options={products.map((p) => ({ label: p.name, value: p.id }))}
          />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Input
              label="Qty"
              type="number"
              required
              value={form.qty}
              onChange={(e) => setForm({ ...form, qty: e.target.value })}
            />
            <Input
              label="Damaged Qty"
              type="number"
              value={form.damagedQty}
              onChange={(e) => setForm({ ...form, damagedQty: e.target.value })}
            />
            <Input
              label="Unit Cost (₹)"
              type="number"
              step="0.01"
              required
              value={form.unitCostRupees}
              onChange={(e) => setForm({ ...form, unitCostRupees: e.target.value })}
            />
            <Select
              label="GST %"
              value={form.gstRate}
              onChange={(e) => setForm({ ...form, gstRate: e.target.value })}
              options={[
                { label: '0%', value: '0' },
                { label: '5%', value: '5' },
                { label: '12%', value: '12' },
                { label: '18%', value: '18' },
                { label: '28%', value: '28' },
              ]}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input
              label="Discount %"
              type="number"
              value={form.discountPercent}
              onChange={(e) => setForm({ ...form, discountPercent: e.target.value })}
            />
            <Input
              label="Paid Now (₹)"
              type="number"
              step="0.01"
              value={form.paidRupees}
              onChange={(e) => setForm({ ...form, paidRupees: e.target.value })}
            />
          </div>
          {form.purchaseType !== 'purchase_order' && (
            <Switch
              checked={form.confirmGoodsReceipt}
              onChange={(v) => setForm({ ...form, confirmGoodsReceipt: v })}
              label="Confirm Goods Receipt immediately (updates stock & weighted cost)"
            />
          )}
        </form>
      </Modal>

      {/* Supplier Payment Modal */}
      <Modal
        open={payOpen}
        onClose={() => setPayOpen(false)}
        title="Record Supplier Payment"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPayOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="sup-pay-form">
              Save Payment
            </Button>
          </>
        }
      >
        <form id="sup-pay-form" onSubmit={handleRecordPayment} className="space-y-4">
          <Input
            label="Amount (₹)"
            type="number"
            step="0.01"
            required
            value={payForm.amountRupees}
            onChange={(e) => setPayForm({ ...payForm, amountRupees: e.target.value })}
          />
          <Select
            label="Mode"
            value={payForm.mode}
            onChange={(e) => setPayForm({ ...payForm, mode: e.target.value })}
            options={[
              { label: 'Bank Transfer', value: 'Bank Transfer' },
              { label: 'UPI', value: 'UPI' },
              { label: 'Cash', value: 'Cash' },
              { label: 'Card', value: 'Card' },
            ]}
          />
        </form>
      </Modal>
    </div>
  );
}
