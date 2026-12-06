import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChefHat,
  Clock,
  Layers,
  Plus,
  Receipt,
  ShieldCheck,
  Tag,
  UtensilsCrossed,
  Wrench,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  CardSubtitle,
  CardTitle,
  DataTable,
  EmptyState,
  Input,
  Modal,
  Select,
  toast,
} from '@/components/ui';
import { api, getApiErrorMessage } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { useAuthStore } from '@/stores/authStore';

interface DiningTableItem {
  id: string;
  tableNumber: string;
  capacity: number;
  status: 'available' | 'occupied' | 'reserved';
}

interface KotItem {
  id: string;
  kotNo: string;
  tableNumber: string;
  waiterName: string;
  serviceChargePercent: number;
  status: 'open' | 'preparing' | 'ready' | 'served';
  items: Array<{ name: string; qty: number; unitPricePaise: number }>;
}

interface ServiceRecordItem {
  id: string;
  recordType: string;
  recordNo: string;
  customerName: string;
  productName: string;
  serialNumber: string;
  hoursLogged: number;
  totalPaise: number;
  status: string;
}

interface WholesaleRuleItem {
  id: string;
  customerName: string;
  productName: string;
  sku: string;
  standardPricePaise: number;
  customPricePaise: number;
  minQty: number;
}

export function IndustryHubPage() {
  const { activeBusinessId, memberships } = useAuthStore();
  const activeBusiness = memberships.find((m) => m.businessId === activeBusinessId);
  const businessType = activeBusiness?.businessType ?? 'retail';

  const [tables, setTables] = useState<DiningTableItem[]>([]);
  const [kots, setKots] = useState<KotItem[]>([]);
  const [serviceRecords, setServiceRecords] = useState<ServiceRecordItem[]>([]);
  const [wholesaleRules, setWholesaleRules] = useState<WholesaleRuleItem[]>([]);
  const [products, setProducts] = useState<Array<{ id: string; name: string; sku: string; stock: number; sellingPricePaise: number }>>([]);
  const [customers, setCustomers] = useState<Array<{ id: string; name: string }>>([]);

  // Restaurant modals
  const [tableModalOpen, setTableModalOpen] = useState(false);
  const [tableForm, setTableForm] = useState({ tableNumber: 'T-01', capacity: '4' });
  const [kotModalOpen, setKotModalOpen] = useState(false);
  const [kotForm, setKotForm] = useState({ tableId: '', productId: '', qty: '2', notes: '' });

  // Service / Electronics modal
  const [svcModalOpen, setSvcModalOpen] = useState(false);
  const [svcForm, setSvcForm] = useState({
    recordType: businessType === 'electronics' ? 'warranty_claim' : 'work_order',
    customerName: '',
    productName: '',
    serialNumber: '',
    hoursLogged: '2',
    hourlyRateRupees: '1500',
  });

  // Wholesale rule modal
  const [wsModalOpen, setWsModalOpen] = useState(false);
  const [wsForm, setWsForm] = useState({
    customerId: '',
    productId: '',
    customPriceRupees: '850',
    minQty: '10',
  });

  const loadIndustryData = useCallback(async () => {
    if (!activeBusinessId) return;
    try {
      const [prodRes, custRes] = await Promise.all([
        api.get(`/businesses/${activeBusinessId}/products`),
        api.get(`/businesses/${activeBusinessId}/customers`),
      ]);
      const prods = prodRes.data.data.products;
      const custs = custRes.data.data.customers;
      setProducts(prods);
      setCustomers(custs);
      setKotForm((p) => ({ ...p, productId: p.productId || prods[0]?.id || '' }));
      setWsForm((p) => ({
        ...p,
        productId: p.productId || prods[0]?.id || '',
        customerId: p.customerId || custs[0]?.id || '',
      }));

      if (businessType === 'restaurant' || businessType === 'cafe') {
        const [tRes, kRes] = await Promise.all([
          api.get(`/businesses/${activeBusinessId}/restaurant/tables`),
          api.get(`/businesses/${activeBusinessId}/restaurant/kots`),
        ]);
        setTables(tRes.data.data.tables);
        setKots(kRes.data.data.kots);
      } else if (
        businessType === 'electronics' ||
        businessType === 'service' ||
        businessType === 'agency'
      ) {
        const sRes = await api.get(`/businesses/${activeBusinessId}/industry/service-records`);
        setServiceRecords(sRes.data.data.records);
      } else if (businessType === 'wholesale' || businessType === 'distributor') {
        const wRes = await api.get(`/businesses/${activeBusinessId}/industry/wholesale-pricing`);
        setWholesaleRules(wRes.data.data.rules);
      }
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  }, [activeBusinessId, businessType]);

  useEffect(() => {
    void loadIndustryData();
  }, [loadIndustryData]);

  // Restaurant handlers
  const handleCreateTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusinessId) return;
    try {
      await api.post(`/businesses/${activeBusinessId}/restaurant/tables`, {
        tableNumber: tableForm.tableNumber,
        capacity: Number(tableForm.capacity),
      });
      toast('Table added', { variant: 'success' });
      setTableModalOpen(false);
      await loadIndustryData();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const handleCreateKot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusinessId) return;
    try {
      await api.post(`/businesses/${activeBusinessId}/restaurant/kots`, {
        tableId: kotForm.tableId || null,
        items: [
          {
            productId: kotForm.productId,
            qty: Number(kotForm.qty || 1),
            notes: kotForm.notes || undefined,
          },
        ],
      });
      toast('Kitchen Order Ticket sent to KDS', { variant: 'success' });
      setKotModalOpen(false);
      await loadIndustryData();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const handleKotStatus = async (kotId: string, status: KotItem['status']) => {
    if (!activeBusinessId) return;
    await api.patch(`/businesses/${activeBusinessId}/restaurant/kots/${kotId}/status`, { status });
    await loadIndustryData();
  };

  const handleKotCheckout = async (kotId: string) => {
    if (!activeBusinessId) return;
    try {
      const res = await api.post(`/businesses/${activeBusinessId}/restaurant/kots/${kotId}/checkout`, {
        paymentMode: 'UPI',
      });
      toast(`Table billed: ${res.data.data.invoice.invoiceNo}`, { variant: 'success' });
      await loadIndustryData();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const handleCreateServiceRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusinessId) return;
    try {
      await api.post(`/businesses/${activeBusinessId}/industry/service-records`, {
        recordType: svcForm.recordType,
        customerName: svcForm.customerName,
        productName: svcForm.productName,
        serialNumber: svcForm.serialNumber || undefined,
        hoursLogged: Number(svcForm.hoursLogged || 0),
        hourlyRatePaise: Math.round(Number(svcForm.hourlyRateRupees || 0) * 100),
      });
      toast('Service record created', { variant: 'success' });
      setSvcModalOpen(false);
      await loadIndustryData();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const handleSaveWholesaleRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusinessId) return;
    try {
      await api.post(`/businesses/${activeBusinessId}/industry/wholesale-pricing`, {
        customerId: wsForm.customerId,
        productId: wsForm.productId,
        customPricePaise: Math.round(Number(wsForm.customPriceRupees || 0) * 100),
        minQty: Number(wsForm.minQty || 1),
      });
      toast('Customer-specific price rule saved', { variant: 'success' });
      setWsModalOpen(false);
      await loadIndustryData();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-bp-text capitalize">
            {businessType} Operations Hub
          </h1>
          <p className="text-sm text-bp-text-secondary">
            Configurable industry workflows sharing the unified BillPro billing and inventory core.
          </p>
        </div>
        <Badge variant="primary">Active Profile: {businessType.toUpperCase()}</Badge>
      </div>

      {/* RESTAURANT & CAFE */}
      {(businessType === 'restaurant' || businessType === 'cafe') && (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-2.5">
            <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setTableModalOpen(true)}>
              Add Table
            </Button>
            <Button
              variant="soft"
              leftIcon={<UtensilsCrossed className="h-4 w-4" />}
              disabled={products.length === 0}
              onClick={() => setKotModalOpen(true)}
            >
              New KOT Order
            </Button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            {tables.map((t) => (
              <Card key={t.id} className="text-center space-y-2">
                <p className="font-display text-lg font-extrabold text-bp-text">{t.tableNumber}</p>
                <p className="text-xs text-bp-text-secondary">{t.capacity} seats</p>
                <Badge
                  variant={
                    t.status === 'available'
                      ? 'success'
                      : t.status === 'occupied'
                        ? 'warning'
                        : 'primary'
                  }
                >
                  {t.status}
                </Badge>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Kitchen Display Screen (KDS)</CardTitle>
                <CardSubtitle>Live Kitchen Order Tickets</CardSubtitle>
              </div>
              <ChefHat className="h-5 w-5 text-bp-primary" />
            </CardHeader>
            {kots.length === 0 ? (
              <EmptyState
                title="No active kitchen tickets"
                description="Create a KOT to send orders to the kitchen display."
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {kots.map((k) => (
                  <div
                    key={k.id}
                    className="rounded-2xl border border-bp-border bg-bp-surface-subtle/50 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-mono text-xs font-bold text-bp-primary">{k.kotNo}</p>
                        <p className="text-sm font-bold text-bp-text">
                          Table {k.tableNumber} · {k.waiterName}
                        </p>
                      </div>
                      <Badge variant="primary">{k.status}</Badge>
                    </div>
                    <div className="text-xs space-y-1">
                      {k.items.map((item, idx) => (
                        <div key={idx} className="flex justify-between">
                          <span>
                            {item.qty}x {item.name}
                          </span>
                          <span className="font-semibold">
                            {formatINR(item.unitPricePaise * item.qty)}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-2 border-t border-bp-border">
                      {k.status === 'open' && (
                        <Button size="sm" onClick={() => void handleKotStatus(k.id, 'preparing')}>
                          Start Preparing
                        </Button>
                      )}
                      {k.status === 'preparing' && (
                        <Button size="sm" onClick={() => void handleKotStatus(k.id, 'ready')}>
                          Mark Ready
                        </Button>
                      )}
                      {(k.status === 'ready' || k.status === 'served') && (
                        <Button
                          size="sm"
                          leftIcon={<Receipt className="h-3.5 w-3.5" />}
                          onClick={() => void handleKotCheckout(k.id)}
                        >
                          Bill Table
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* ELECTRONICS / SERVICES / AGENCY */}
      {(businessType === 'electronics' ||
        businessType === 'service' ||
        businessType === 'agency') && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button leftIcon={<Wrench className="h-4 w-4" />} onClick={() => setSvcModalOpen(true)}>
              {businessType === 'electronics' ? 'New Warranty / Repair' : 'New Work Order / Quote'}
            </Button>
          </div>
          <DataTable
            data={serviceRecords}
            keyExtractor={(r) => r.id}
            emptyTitle="No service records"
            emptyDescription="Create a warranty claim, service quotation, or time-based work order."
            columns={[
              { key: 'no', header: 'Record #', render: (r) => <span className="font-mono font-bold text-bp-primary">{r.recordNo}</span> },
              { key: 'type', header: 'Type', render: (r) => <Badge variant="primary">{r.recordType.replace('_', ' ')}</Badge> },
              { key: 'cust', header: 'Customer', render: (r) => r.customerName },
              { key: 'prod', header: 'Item / Service', render: (r) => `${r.productName}${r.serialNumber ? ` (SN: ${r.serialNumber})` : ''}` },
              { key: 'hrs', header: 'Hours', align: 'right', render: (r) => <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> {r.hoursLogged}h</span> },
              { key: 'total', header: 'Amount', align: 'right', render: (r) => formatINR(r.totalPaise) },
              { key: 'status', header: 'Status', render: (r) => <Badge variant="success">{r.status}</Badge> },
            ]}
          />
        </div>
      )}

      {/* WHOLESALE / DISTRIBUTOR */}
      {(businessType === 'wholesale' || businessType === 'distributor') && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button
              leftIcon={<Tag className="h-4 w-4" />}
              disabled={customers.length === 0 || products.length === 0}
              onClick={() => setWsModalOpen(true)}
            >
              Add Customer Price Rule
            </Button>
          </div>
          <DataTable
            data={wholesaleRules}
            keyExtractor={(r) => r.id}
            emptyTitle="No customer-specific price rules"
            emptyDescription="Configure bulk quantity tiers and negotiated B2B pricing."
            columns={[
              { key: 'cust', header: 'Customer', render: (r) => <span className="font-semibold">{r.customerName}</span> },
              { key: 'prod', header: 'Product', render: (r) => `${r.productName} (${r.sku})` },
              { key: 'min', header: 'Min Qty', align: 'right', render: (r) => r.minQty },
              { key: 'std', header: 'Standard', align: 'right', render: (r) => formatINR(r.standardPricePaise) },
              { key: 'custom', header: 'Contract Price', align: 'right', render: (r) => <span className="font-bold text-bp-primary">{formatINR(r.customPricePaise)}</span> },
            ]}
          />
        </div>
      )}

      {/* CLOTHING / PHARMACY / GROCERY / RETAIL */}
      {(businessType === 'clothing' ||
        businessType === 'pharmacy' ||
        businessType === 'grocery' ||
        businessType === 'retail') && (
        <Card className="space-y-3">
          <CardHeader>
            <div>
              <CardTitle>
                {businessType === 'clothing'
                  ? 'Clothing Variant Matrix (Size & Color)'
                  : businessType === 'pharmacy'
                    ? 'Pharmacy Batch, Expiry & Schedule Compliance'
                    : businessType === 'grocery'
                      ? 'Grocery Weight-Based & Barcode Catalog'
                      : 'Retail Quick-Sell Catalog'}
              </CardTitle>
              <CardSubtitle>
                Powered by the unified Products &amp; Inventory engine
              </CardSubtitle>
            </div>
            {businessType === 'pharmacy' ? (
              <ShieldCheck className="h-5 w-5 text-bp-primary" />
            ) : (
              <Layers className="h-5 w-5 text-bp-primary" />
            )}
          </CardHeader>
          <DataTable
            data={products}
            keyExtractor={(p) => p.id}
            columns={[
              { key: 'sku', header: 'SKU', render: (p) => <span className="font-mono text-xs">{p.sku}</span> },
              { key: 'name', header: 'Product', render: (p) => <span className="font-semibold">{p.name}</span> },
              { key: 'stock', header: 'Stock', align: 'right', render: (p) => <Badge variant="success">{p.stock}</Badge> },
              { key: 'price', header: 'Price', align: 'right', render: (p) => formatINR(p.sellingPricePaise) },
            ]}
          />
        </Card>
      )}

      {/* Restaurant Table Modal */}
      <Modal
        open={tableModalOpen}
        onClose={() => setTableModalOpen(false)}
        title="Add Dining Table"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setTableModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="add-table-form">
              Save Table
            </Button>
          </>
        }
      >
        <form id="add-table-form" onSubmit={handleCreateTable} className="space-y-3.5">
          <Input
            label="Table Number"
            required
            value={tableForm.tableNumber}
            onChange={(e) => setTableForm({ ...tableForm, tableNumber: e.target.value })}
          />
          <Input
            label="Seating Capacity"
            type="number"
            required
            value={tableForm.capacity}
            onChange={(e) => setTableForm({ ...tableForm, capacity: e.target.value })}
          />
        </form>
      </Modal>

      {/* New KOT Modal */}
      <Modal
        open={kotModalOpen}
        onClose={() => setKotModalOpen(false)}
        title="New Kitchen Order Ticket"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setKotModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="add-kot-form" leftIcon={<CheckCircle2 className="h-4 w-4" />}>
              Send to Kitchen
            </Button>
          </>
        }
      >
        <form id="add-kot-form" onSubmit={handleCreateKot} className="space-y-3.5">
          <Select
            label="Table"
            value={kotForm.tableId}
            onChange={(e) => setKotForm({ ...kotForm, tableId: e.target.value })}
            options={[
              { label: 'Takeaway', value: '' },
              ...tables.map((t) => ({ label: `${t.tableNumber} (${t.status})`, value: t.id })),
            ]}
          />
          <Select
            label="Menu Item"
            value={kotForm.productId}
            onChange={(e) => setKotForm({ ...kotForm, productId: e.target.value })}
            options={products.map((p) => ({ label: p.name, value: p.id }))}
          />
          <Input
            label="Qty"
            type="number"
            required
            value={kotForm.qty}
            onChange={(e) => setKotForm({ ...kotForm, qty: e.target.value })}
          />
          <Input
            label="Kitchen Notes"
            placeholder="e.g. Less spicy"
            value={kotForm.notes}
            onChange={(e) => setKotForm({ ...kotForm, notes: e.target.value })}
          />
        </form>
      </Modal>

      {/* Service / Warranty Modal */}
      <Modal
        open={svcModalOpen}
        onClose={() => setSvcModalOpen(false)}
        title="New Service / Warranty Record"
        footer={
          <>
            <Button variant="ghost" onClick={() => setSvcModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="svc-form">
              Save Record
            </Button>
          </>
        }
      >
        <form id="svc-form" onSubmit={handleCreateServiceRecord} className="space-y-3.5">
          <Select
            label="Record Type"
            value={svcForm.recordType}
            onChange={(e) => setSvcForm({ ...svcForm, recordType: e.target.value })}
            options={[
              { label: 'Work Order (Time-Based)', value: 'work_order' },
              { label: 'Service Quotation', value: 'quotation' },
              { label: 'Electronics Warranty Claim', value: 'warranty_claim' },
            ]}
          />
          <Input
            label="Customer Name"
            required
            value={svcForm.customerName}
            onChange={(e) => setSvcForm({ ...svcForm, customerName: e.target.value })}
          />
          <Input
            label="Product / Service Title"
            required
            value={svcForm.productName}
            onChange={(e) => setSvcForm({ ...svcForm, productName: e.target.value })}
          />
          <Input
            label="Serial / IMEI Number (Optional)"
            value={svcForm.serialNumber}
            onChange={(e) => setSvcForm({ ...svcForm, serialNumber: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Hours Logged"
              type="number"
              step="0.5"
              value={svcForm.hoursLogged}
              onChange={(e) => setSvcForm({ ...svcForm, hoursLogged: e.target.value })}
            />
            <Input
              label="Hourly Rate (₹)"
              type="number"
              value={svcForm.hourlyRateRupees}
              onChange={(e) => setSvcForm({ ...svcForm, hourlyRateRupees: e.target.value })}
            />
          </div>
        </form>
      </Modal>

      {/* Wholesale Price Rule Modal */}
      <Modal
        open={wsModalOpen}
        onClose={() => setWsModalOpen(false)}
        title="Customer-Specific Wholesale Price"
        footer={
          <>
            <Button variant="ghost" onClick={() => setWsModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="ws-form">
              Save Price Rule
            </Button>
          </>
        }
      >
        <form id="ws-form" onSubmit={handleSaveWholesaleRule} className="space-y-3.5">
          <Select
            label="Customer"
            value={wsForm.customerId}
            onChange={(e) => setWsForm({ ...wsForm, customerId: e.target.value })}
            options={customers.map((c) => ({ label: c.name, value: c.id }))}
          />
          <Select
            label="Product"
            value={wsForm.productId}
            onChange={(e) => setWsForm({ ...wsForm, productId: e.target.value })}
            options={products.map((p) => ({ label: p.name, value: p.id }))}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Custom Unit Price (₹)"
              type="number"
              step="0.01"
              required
              value={wsForm.customPriceRupees}
              onChange={(e) => setWsForm({ ...wsForm, customPriceRupees: e.target.value })}
            />
            <Input
              label="Minimum Order Qty"
              type="number"
              required
              value={wsForm.minQty}
              onChange={(e) => setWsForm({ ...wsForm, minQty: e.target.value })}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
