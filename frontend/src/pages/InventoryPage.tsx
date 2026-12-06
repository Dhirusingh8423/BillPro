import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Boxes,
  CalendarClock,
  IndianRupee,
  Plus,
  Warehouse as WarehouseIcon,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  DataTable,
  ErrorState,
  FilterPills,
  Input,
  Modal,
  Select,
  StatCard,
  StatCardSkeleton,
  toast,
  type ColumnDef,
} from '@/components/ui';
import { api, getApiErrorMessage } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { useAuthStore } from '@/stores/authStore';

interface StockBalanceRow {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  unit: string;
  warehouseName: string;
  warehouseCode: string;
  branchName: string;
  quantity: number;
  valuationPaise: number;
  isLowStock: boolean;
}

interface StockMovementRow {
  id: string;
  productName: string;
  sku: string;
  warehouseName: string;
  toWarehouseName: string | null;
  type: string;
  quantityDelta: number;
  balanceAfter: number;
  totalValuePaise: number;
  batchNumber: string | null;
  expiryDate: string | null;
  note: string;
  createdAt: string;
}

interface BatchExpiryRow {
  id: string;
  productName: string;
  sku: string;
  warehouseName: string;
  batchNumber: string;
  quantity: number;
  expiryDate: string | null;
  isExpired: boolean;
}

interface WarehouseRow {
  id: string;
  name: string;
  code: string;
  city: string;
  isDefault: boolean;
  branch: { id: string; name: string; code: string } | null;
}

interface ProductOption {
  id: string;
  name: string;
  sku: string;
}

type InvTab = 'balances' | 'movements' | 'batches' | 'warehouses';

export function InventoryPage() {
  const { activeBusinessId, branches } = useAuthStore();
  const [tab, setTab] = useState<InvTab>('balances');
  const [summary, setSummary] = useState<{
    totalUnits: number;
    totalValuationPaise: number;
    totalRetailValuePaise: number;
    balances: StockBalanceRow[];
  } | null>(null);
  const [movements, setMovements] = useState<StockMovementRow[]>([]);
  const [batches, setBatches] = useState<BatchExpiryRow[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseRow[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Stock Movement Modal
  const [moveOpen, setMoveOpen] = useState(false);
  const [moveForm, setMoveForm] = useState({
    productId: '',
    warehouseId: '',
    toWarehouseId: '',
    type: 'stock_in',
    quantity: '10',
    batchNumber: '',
    expiryDate: '',
    note: '',
  });

  // Warehouse Modal
  const [whOpen, setWhOpen] = useState(false);
  const [whForm, setWhForm] = useState({
    branchId: '',
    name: '',
    code: '',
    city: '',
  });

  const loadData = useCallback(async () => {
    if (!activeBusinessId) return;
    setLoading(true);
    setError(null);
    try {
      const [sumRes, movRes, batRes, whRes, prodRes] = await Promise.all([
        api.get(`/businesses/${activeBusinessId}/inventory/summary`),
        api.get(`/businesses/${activeBusinessId}/inventory/movements`),
        api.get(`/businesses/${activeBusinessId}/inventory/batches`),
        api.get(`/businesses/${activeBusinessId}/warehouses`),
        api.get(`/businesses/${activeBusinessId}/products`),
      ]);
      setSummary(sumRes.data.data);
      setMovements(movRes.data.data.movements);
      setBatches(batRes.data.data.batches);
      const whList = whRes.data.data.warehouses as WarehouseRow[];
      const prodList = prodRes.data.data.products as ProductOption[];
      setWarehouses(whList);
      setProducts(prodList);
      setMoveForm((prev) => ({
        ...prev,
        productId: prev.productId || prodList[0]?.id || '',
        warehouseId: prev.warehouseId || whList[0]?.id || '',
      }));
      setWhForm((prev) => ({
        ...prev,
        branchId: prev.branchId || branches[0]?.id || '',
      }));
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load inventory'));
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId, branches]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleRecordMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusinessId) return;
    try {
      await api.post(`/businesses/${activeBusinessId}/inventory/movements`, {
        productId: moveForm.productId,
        warehouseId: moveForm.warehouseId,
        toWarehouseId: moveForm.type === 'transfer' ? moveForm.toWarehouseId : undefined,
        type: moveForm.type,
        quantity: Number(moveForm.quantity),
        batchNumber: moveForm.batchNumber || undefined,
        expiryDate: moveForm.expiryDate || undefined,
        note: moveForm.note || undefined,
      });
      toast('Stock movement recorded', { variant: 'success' });
      setMoveOpen(false);
      await loadData();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const handleCreateWarehouse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusinessId) return;
    try {
      await api.post(`/businesses/${activeBusinessId}/warehouses`, whForm);
      toast('Warehouse created', { variant: 'success' });
      setWhOpen(false);
      setWhForm({ branchId: branches[0]?.id ?? '', name: '', code: '', city: '' });
      await loadData();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const balanceColumns: ColumnDef<StockBalanceRow>[] = [
    {
      key: 'product',
      header: 'Product / SKU',
      render: (r) => (
        <div>
          <p className="font-semibold text-bp-text">{r.productName}</p>
          <p className="font-mono text-[11px] text-bp-text-secondary">{r.sku}</p>
        </div>
      ),
    },
    {
      key: 'warehouse',
      header: 'Branch / Warehouse',
      render: (r) => (
        <div>
          <p className="text-xs font-semibold text-bp-text">{r.warehouseName}</p>
          <p className="text-[11px] text-bp-text-secondary">
            {r.branchName} · {r.warehouseCode}
          </p>
        </div>
      ),
    },
    {
      key: 'qty',
      header: 'Available',
      align: 'right',
      render: (r) => (
        <Badge variant={r.isLowStock ? 'warning' : 'success'} dot>
          {r.quantity} {r.unit}
        </Badge>
      ),
    },
    {
      key: 'val',
      header: 'Stock Value (Cost)',
      align: 'right',
      render: (r) => (
        <span className="font-display font-bold text-bp-text">{formatINR(r.valuationPaise)}</span>
      ),
    },
  ];

  const movementColumns: ColumnDef<StockMovementRow>[] = [
    {
      key: 'date',
      header: 'Date',
      render: (m) => (
        <span className="text-xs text-bp-text-secondary">
          {new Date(m.createdAt).toLocaleString('en-IN')}
        </span>
      ),
    },
    {
      key: 'product',
      header: 'Product',
      render: (m) => (
        <div>
          <p className="text-xs font-semibold text-bp-text">{m.productName}</p>
          <p className="font-mono text-[11px] text-bp-text-secondary">{m.sku}</p>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      render: (m) => <Badge variant="primary">{m.type.replace('_', ' ')}</Badge>,
    },
    {
      key: 'wh',
      header: 'Warehouse',
      render: (m) => (
        <span className="text-xs text-bp-text-secondary">
          {m.warehouseName}
          {m.toWarehouseName ? ` → ${m.toWarehouseName}` : ''}
        </span>
      ),
    },
    {
      key: 'delta',
      header: 'Delta',
      align: 'right',
      render: (m) => (
        <span
          className={`font-mono text-xs font-bold ${
            m.quantityDelta >= 0 ? 'text-bp-success' : 'text-bp-danger'
          }`}
        >
          {m.quantityDelta >= 0 ? `+${m.quantityDelta}` : m.quantityDelta}
        </span>
      ),
    },
    {
      key: 'after',
      header: 'Balance',
      align: 'right',
      render: (m) => <span className="text-xs font-semibold">{m.balanceAfter}</span>,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-bp-text">
            Inventory &amp; Warehouses
          </h1>
          <p className="text-sm text-bp-text-secondary">
            Stock valuation, branch-wise balances, warehouse transfers, and batch/expiry tracking.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            leftIcon={<WarehouseIcon className="h-4 w-4" />}
            onClick={() => setWhOpen(true)}
          >
            New Warehouse
          </Button>
          <Button
            leftIcon={<ArrowLeftRight className="h-4 w-4" />}
            disabled={products.length === 0}
            onClick={() => setMoveOpen(true)}
          >
            Record Stock Movement
          </Button>
        </div>
      </div>

      {error ? (
        <ErrorState description={error} onRetry={() => void loadData()} />
      ) : loading || !summary ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard
              title="Total Stock Valuation (Cost)"
              value={formatINR(summary.totalValuationPaise)}
              icon={<IndianRupee className="h-4 w-4" />}
              subtitle={`Retail potential ${formatINR(summary.totalRetailValuePaise)}`}
            />
            <StatCard
              title="Total Units on Hand"
              value={String(summary.totalUnits)}
              icon={<Boxes className="h-4 w-4" />}
              subtitle={`Across ${warehouses.length} warehouse(s)`}
            />
            <StatCard
              title="Expiring / Tracked Batches"
              value={String(batches.length)}
              delta={batches.some((b) => b.isExpired) ? 'Expired items' : 'Monitored'}
              deltaType={batches.some((b) => b.isExpired) ? 'negative' : 'positive'}
              icon={<CalendarClock className="h-4 w-4" />}
              subtitle="Within 90-day window"
            />
          </div>

          <FilterPills
            value={tab}
            onChange={(v) => setTab(v as InvTab)}
            options={[
              { label: 'Stock Balances', value: 'balances', count: summary.balances.length },
              { label: 'Movement History', value: 'movements', count: movements.length },
              { label: 'Batch & Expiry', value: 'batches', count: batches.length },
              { label: 'Warehouses', value: 'warehouses', count: warehouses.length },
            ]}
          />

          {tab === 'balances' && (
            <DataTable
              data={summary.balances}
              columns={balanceColumns}
              keyExtractor={(r) => r.id}
              emptyTitle="No stock balances yet"
              emptyDescription="Add products with opening stock or record a Stock In movement."
            />
          )}

          {tab === 'movements' && (
            <DataTable
              data={movements}
              columns={movementColumns}
              keyExtractor={(m) => m.id}
              emptyTitle="No stock movements recorded"
              emptyDescription="Opening stock, stock-in, stock-out, and transfers appear here."
            />
          )}

          {tab === 'batches' && (
            <DataTable
              data={batches}
              keyExtractor={(b) => b.id}
              emptyTitle="No batch-tracked inventory"
              emptyDescription="Record a stock movement with a batch number and expiry date to monitor it here."
              columns={[
                {
                  key: 'product',
                  header: 'Product',
                  render: (b) => (
                    <div>
                      <p className="font-semibold text-bp-text">{b.productName}</p>
                      <p className="font-mono text-[11px] text-bp-text-secondary">{b.sku}</p>
                    </div>
                  ),
                },
                {
                  key: 'batch',
                  header: 'Batch #',
                  render: (b) => <span className="font-mono text-xs font-bold">{b.batchNumber}</span>,
                },
                {
                  key: 'wh',
                  header: 'Warehouse',
                  render: (b) => <span className="text-xs">{b.warehouseName}</span>,
                },
                {
                  key: 'qty',
                  header: 'Qty',
                  align: 'right',
                  render: (b) => <span className="font-semibold">{b.quantity}</span>,
                },
                {
                  key: 'expiry',
                  header: 'Expiry',
                  render: (b) =>
                    b.expiryDate ? (
                      <Badge variant={b.isExpired ? 'danger' : 'warning'}>
                        {new Date(b.expiryDate).toLocaleDateString('en-IN')}
                        {b.isExpired ? ' (Expired)' : ''}
                      </Badge>
                    ) : (
                      <span className="text-xs text-bp-text-secondary">No expiry</span>
                    ),
                },
              ]}
            />
          )}

          {tab === 'warehouses' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {warehouses.map((w) => (
                <Card key={w.id} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-bold text-bp-text">{w.name}</h3>
                    {w.isDefault && <Badge variant="primary">Default</Badge>}
                  </div>
                  <p className="font-mono text-xs text-bp-text-secondary">{w.code}</p>
                  <p className="text-xs text-bp-text-secondary">
                    Branch: {w.branch?.name ?? 'HQ'} {w.city ? `· ${w.city}` : ''}
                  </p>
                </Card>
              ))}
            </div>
          )}
        </>
      )}

      {/* Stock Movement Modal */}
      <Modal
        open={moveOpen}
        onClose={() => setMoveOpen(false)}
        title="Record Stock Movement"
        description="Atomic, ledger-backed operation with overselling protection."
        footer={
          <>
            <Button variant="ghost" onClick={() => setMoveOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="stock-move-form">
              Apply Movement
            </Button>
          </>
        }
      >
        <form id="stock-move-form" onSubmit={handleRecordMovement} className="space-y-4">
          <Select
            label="Movement Type"
            value={moveForm.type}
            onChange={(e) => setMoveForm({ ...moveForm, type: e.target.value })}
            options={[
              { label: 'Stock In (Purchase / Return)', value: 'stock_in' },
              { label: 'Stock Out (Damage / Issue)', value: 'stock_out' },
              { label: 'Warehouse Transfer', value: 'transfer' },
              { label: 'Stock Adjustment (+/-)', value: 'adjustment' },
              { label: 'Opening Stock', value: 'opening' },
            ]}
          />
          <Select
            label="Product"
            value={moveForm.productId}
            onChange={(e) => setMoveForm({ ...moveForm, productId: e.target.value })}
            options={products.map((p) => ({ label: `${p.name} (${p.sku})`, value: p.id }))}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Select
              label={moveForm.type === 'transfer' ? 'Source Warehouse' : 'Warehouse'}
              value={moveForm.warehouseId}
              onChange={(e) => setMoveForm({ ...moveForm, warehouseId: e.target.value })}
              options={warehouses.map((w) => ({ label: `${w.name} (${w.code})`, value: w.id }))}
            />
            {moveForm.type === 'transfer' && (
              <Select
                label="Destination Warehouse"
                value={moveForm.toWarehouseId}
                onChange={(e) => setMoveForm({ ...moveForm, toWarehouseId: e.target.value })}
                options={[
                  { label: 'Select destination...', value: '' },
                  ...warehouses
                    .filter((w) => w.id !== moveForm.warehouseId)
                    .map((w) => ({ label: `${w.name} (${w.code})`, value: w.id })),
                ]}
              />
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Quantity"
              type="number"
              required
              value={moveForm.quantity}
              onChange={(e) => setMoveForm({ ...moveForm, quantity: e.target.value })}
            />
            <Input
              label="Batch # (Optional)"
              value={moveForm.batchNumber}
              onChange={(e) => setMoveForm({ ...moveForm, batchNumber: e.target.value.toUpperCase() })}
            />
            <Input
              label="Expiry Date"
              type="date"
              value={moveForm.expiryDate}
              onChange={(e) => setMoveForm({ ...moveForm, expiryDate: e.target.value })}
            />
          </div>
          <Input
            label="Note / Reference"
            placeholder="e.g. PO-2026-014 or Stock Audit"
            value={moveForm.note}
            onChange={(e) => setMoveForm({ ...moveForm, note: e.target.value })}
          />
        </form>
      </Modal>

      {/* New Warehouse Modal */}
      <Modal
        open={whOpen}
        onClose={() => setWhOpen(false)}
        title="Create Warehouse"
        footer={
          <>
            <Button variant="ghost" onClick={() => setWhOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="wh-form" leftIcon={<Plus className="h-4 w-4" />}>
              Create
            </Button>
          </>
        }
      >
        <form id="wh-form" onSubmit={handleCreateWarehouse} className="space-y-4">
          <Select
            label="Branch"
            value={whForm.branchId}
            onChange={(e) => setWhForm({ ...whForm, branchId: e.target.value })}
            options={branches.map((b) => ({ label: `${b.name} (${b.code})`, value: b.id }))}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input
              label="Warehouse Name"
              required
              value={whForm.name}
              onChange={(e) => setWhForm({ ...whForm, name: e.target.value })}
            />
            <Input
              label="Code"
              required
              placeholder="WH-WEST"
              value={whForm.code}
              onChange={(e) => setWhForm({ ...whForm, code: e.target.value.toUpperCase() })}
            />
          </div>
          <Input
            label="City"
            value={whForm.city}
            onChange={(e) => setWhForm({ ...whForm, city: e.target.value })}
          />
        </form>
      </Modal>
    </div>
  );
}
