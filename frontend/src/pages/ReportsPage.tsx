import { useCallback, useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  BarChart3,
  Boxes,
  Download,
  FileSpreadsheet,
  IndianRupee,
  Printer,
  TrendingUp,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  CardSubtitle,
  CardTitle,
  CategorySalesBarChart,
  DataTable,
  ErrorState,
  FilterPills,
  Modal,
  RevenueAreaChart,
  Skeleton,
  StatCard,
  StatCardSkeleton,
  toast,
} from '@/components/ui';
import { api, getApiErrorMessage } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { useAuthStore } from '@/stores/authStore';

interface AnalyticsResponse {
  sales: {
    daily: Array<{ label: string; salesPaise: number; count: number }>;
    monthly: Array<{ label: string; salesPaise: number; count: number }>;
    annual: Array<{ label: string; salesPaise: number; count: number }>;
    byBranch: Array<{ key: string; label: string; salesPaise: number; count: number }>;
    byCashier: Array<{ key: string; label: string; salesPaise: number; count: number }>;
    byProduct: Array<{ key: string; name: string; unitsSold: number; revenuePaise: number }>;
    byCustomer: Array<{ key: string; name: string; salesPaise: number; count: number }>;
  };
  finance: {
    revenuePaise: number;
    cogsPaise: number;
    expensesPaise: number;
    grossProfitPaise: number;
    netProfitPaise: number;
    outstandingReceivablesPaise: number;
    outstandingPayablesPaise: number;
    cashInflowPaise: number;
    cashOutflowPaise: number;
    netCashFlowPaise: number;
  };
  inventory: {
    currentStockUnits: number;
    stockValuationPaise: number;
    lowStockCount: number;
    lowStock: Array<{ id: string; name: string; sku: string; stock: number; unit: string }>;
    fastMoving: Array<{ name: string; unitsSold: number; revenuePaise: number }>;
    slowMoving: Array<{ name: string; unitsSold: number; revenuePaise: number }>;
    deadStock: Array<{ id: string; name: string; sku: string; stock: number; valuationPaise: number }>;
    expiryReport: Array<{
      id: string;
      productName: string;
      sku: string;
      batchNumber: string;
      quantity: number;
      expiryDate: string;
      isExpired: boolean;
    }>;
  };
  gst: {
    disclaimer: string;
    taxableSalesPaise: number;
    cgstPaise: number;
    sgstPaise: number;
    igstPaise: number;
    cessPaise: number;
    totalOutputGstPaise: number;
    purchaseTaxablePaise: number;
    purchaseCgstPaise: number;
    purchaseSgstPaise: number;
    purchaseIgstPaise: number;
    totalInputGstPaise: number;
    netGstPayablePaise: number;
    hsnSummary: Array<{
      hsn: string;
      gstRate: number;
      qty: number;
      taxablePaise: number;
      cgstPaise: number;
      sgstPaise: number;
      igstPaise: number;
    }>;
  };
}

interface DrilldownTx {
  id: string;
  invoiceNo: string;
  customerName: string;
  issuedAt: string;
  totalPaise: number;
  gstPaise: number;
  status: string;
}

type ReportTab = 'sales' | 'finance' | 'inventory' | 'gst';

export function ReportsPage() {
  const { activeBusinessId, activeBranchId } = useAuthStore();
  const [tab, setTab] = useState<ReportTab>('sales');
  const [granularity, setGranularity] = useState<'daily' | 'monthly' | 'annual'>('daily');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Drill-down modal
  const [drillOpen, setDrillOpen] = useState(false);
  const [drillTitle, setDrillTitle] = useState('');
  const [drillLoading, setDrillLoading] = useState(false);
  const [drillTxs, setDrillTxs] = useState<DrilldownTx[]>([]);

  const loadAnalytics = useCallback(async () => {
    if (!activeBusinessId) return;
    setLoading(true);
    setError(null);
    try {
      const params: Record<string, string> = { branchId: activeBranchId };
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;
      const res = await api.get(`/businesses/${activeBusinessId}/analytics`, { params });
      setData(res.data.data as AnalyticsResponse);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load analytics'));
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId, activeBranchId, startDate, endDate]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const openDrilldown = async (
    dimension: 'branch' | 'cashier' | 'product' | 'customer',
    key: string,
    title: string,
  ) => {
    if (!activeBusinessId) return;
    setDrillTitle(title);
    setDrillOpen(true);
    setDrillLoading(true);
    try {
      const res = await api.get(`/businesses/${activeBusinessId}/analytics/drilldown`, {
        params: { dimension, key },
      });
      setDrillTxs(res.data.data.transactions as DrilldownTx[]);
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
      setDrillTxs([]);
    } finally {
      setDrillLoading(false);
    }
  };

  const handleExportExcel = () => {
    if (!data) return;
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        data.sales.byProduct.map((p) => ({
          Product: p.name,
          UnitsSold: p.unitsSold,
          RevenueINR: (p.revenuePaise / 100).toFixed(2),
        })),
      ),
      'SalesByProduct',
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        data.gst.hsnSummary.map((h) => ({
          HSN: h.hsn,
          GSTRate: `${h.gstRate}%`,
          Qty: h.qty,
          TaxableINR: (h.taxablePaise / 100).toFixed(2),
          CGST_INR: (h.cgstPaise / 100).toFixed(2),
          SGST_INR: (h.sgstPaise / 100).toFixed(2),
          IGST_INR: (h.igstPaise / 100).toFixed(2),
        })),
      ),
      'GST_HSN_Summary',
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        data.inventory.deadStock.map((d) => ({
          SKU: d.sku,
          Product: d.name,
          Stock: d.stock,
          ValuationINR: (d.valuationPaise / 100).toFixed(2),
        })),
      ),
      'DeadStock',
    );
    XLSX.writeFile(wb, 'billpro-analytics-report.xlsx');
    toast('Exported multi-sheet Excel report', { variant: 'success' });
  };

  const salesSeries = data
    ? data.sales[granularity].map((pt) => ({
        label: pt.label,
        revenuePaise: pt.salesPaise,
        expensesPaise: 0,
      }))
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-bp-text">
            Analytics &amp; GST Reports
          </h1>
          <p className="text-sm text-bp-text-secondary">
            Sales trends, profit &amp; cash flow, inventory velocity, and GST return preparation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            leftIcon={<Download className="h-4 w-4" />}
            onClick={handleExportExcel}
          >
            Export Excel
          </Button>
          <Button
            variant="outline"
            leftIcon={<Printer className="h-4 w-4" />}
            onClick={() => window.print()}
          >
            Print / PDF
          </Button>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-[18px] border border-bp-border bg-bp-surface p-3.5">
        <FilterPills
          value={tab}
          onChange={(v) => setTab(v as ReportTab)}
          options={[
            { label: 'Sales Analytics', value: 'sales' },
            { label: 'Finance & Cash Flow', value: 'finance' },
            { label: 'Inventory Intelligence', value: 'inventory' },
            { label: 'GST Return Prep', value: 'gst' },
          ]}
        />
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input
            type="date"
            aria-label="Start date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="h-8 rounded-lg border border-bp-border bg-bp-surface-subtle px-2.5 text-xs"
          />
          <span>to</span>
          <input
            type="date"
            aria-label="End date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="h-8 rounded-lg border border-bp-border bg-bp-surface-subtle px-2.5 text-xs"
          />
        </div>
      </div>

      {error ? (
        <ErrorState description={error} onRetry={() => void loadAnalytics()} />
      ) : loading || !data ? (
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
        </div>
      ) : tab === 'sales' ? (
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Sales Trend</CardTitle>
                <CardSubtitle>Switch between daily, monthly, and annual sales</CardSubtitle>
              </div>
              <FilterPills
                value={granularity}
                onChange={(v) => setGranularity(v as typeof granularity)}
                options={[
                  { label: 'Daily', value: 'daily' },
                  { label: 'Monthly', value: 'monthly' },
                  { label: 'Annual', value: 'annual' },
                ]}
              />
            </CardHeader>
            <RevenueAreaChart data={salesSeries} />
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Sales by Branch</CardTitle>
                  <CardSubtitle>Click any row to drill down into invoices</CardSubtitle>
                </div>
              </CardHeader>
              <DataTable
                data={data.sales.byBranch}
                keyExtractor={(b) => b.key}
                onRowClick={(b) => void openDrilldown('branch', b.key, `Branch: ${b.label}`)}
                columns={[
                  { key: 'label', header: 'Branch', render: (b) => <span className="font-semibold">{b.label}</span> },
                  { key: 'count', header: 'Invoices', align: 'right', render: (b) => b.count },
                  { key: 'sales', header: 'Sales', align: 'right', render: (b) => <span className="font-bold">{formatINR(b.salesPaise)}</span> },
                ]}
              />
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Sales by Cashier</CardTitle>
                  <CardSubtitle>Click any cashier to drill down</CardSubtitle>
                </div>
              </CardHeader>
              <DataTable
                data={data.sales.byCashier}
                keyExtractor={(c) => c.key}
                onRowClick={(c) => void openDrilldown('cashier', c.key, `Cashier: ${c.label}`)}
                columns={[
                  { key: 'label', header: 'Staff', render: (c) => <span className="font-semibold">{c.label}</span> },
                  { key: 'count', header: 'Bills', align: 'right', render: (c) => c.count },
                  { key: 'sales', header: 'Sales', align: 'right', render: (c) => <span className="font-bold">{formatINR(c.salesPaise)}</span> },
                ]}
              />
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Sales by Product</CardTitle>
                  <CardSubtitle>Click any product to drill down</CardSubtitle>
                </div>
              </CardHeader>
              <DataTable
                data={data.sales.byProduct}
                keyExtractor={(p) => p.key}
                onRowClick={(p) => void openDrilldown('product', p.key, `Product: ${p.name}`)}
                columns={[
                  { key: 'name', header: 'Product', render: (p) => <span className="font-semibold">{p.name}</span> },
                  { key: 'qty', header: 'Units', align: 'right', render: (p) => p.unitsSold },
                  { key: 'rev', header: 'Revenue', align: 'right', render: (p) => <span className="font-bold">{formatINR(p.revenuePaise)}</span> },
                ]}
              />
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Sales by Customer</CardTitle>
                  <CardSubtitle>Click any customer to drill down</CardSubtitle>
                </div>
              </CardHeader>
              <DataTable
                data={data.sales.byCustomer}
                keyExtractor={(c) => c.key}
                onRowClick={(c) => void openDrilldown('customer', c.key, `Customer: ${c.name}`)}
                columns={[
                  { key: 'name', header: 'Customer', render: (c) => <span className="font-semibold">{c.name}</span> },
                  { key: 'count', header: 'Orders', align: 'right', render: (c) => c.count },
                  { key: 'sales', header: 'Total', align: 'right', render: (c) => <span className="font-bold">{formatINR(c.salesPaise)}</span> },
                ]}
              />
            </Card>
          </div>
        </div>
      ) : tab === 'finance' ? (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Gross Revenue"
              value={formatINR(data.finance.revenuePaise)}
              icon={<IndianRupee className="h-4 w-4" />}
              subtitle={`COGS ${formatINR(data.finance.cogsPaise)}`}
            />
            <StatCard
              title="Gross Profit"
              value={formatINR(data.finance.grossProfitPaise)}
              icon={<TrendingUp className="h-4 w-4" />}
              subtitle={`Expenses ${formatINR(data.finance.expensesPaise)}`}
            />
            <StatCard
              title="Net Profit (Management)"
              value={formatINR(data.finance.netProfitPaise)}
              icon={<BarChart3 className="h-4 w-4" />}
              subtitle="Reconciled with source records"
            />
            <StatCard
              title="Net Cash Flow"
              value={formatINR(data.finance.netCashFlowPaise)}
              icon={<FileSpreadsheet className="h-4 w-4" />}
              subtitle={`In ${formatINR(data.finance.cashInflowPaise)} / Out ${formatINR(data.finance.cashOutflowPaise)}`}
            />
          </div>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Receivables &amp; Payables Summary</CardTitle>
              </div>
            </CardHeader>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm tabular-nums">
              <div className="rounded-xl border border-bp-border bg-bp-surface-subtle/50 p-4">
                <p className="text-xs text-bp-text-secondary">Outstanding Customer Receivables</p>
                <p className="mt-1 font-display text-xl font-bold text-bp-warning">
                  {formatINR(data.finance.outstandingReceivablesPaise)}
                </p>
              </div>
              <div className="rounded-xl border border-bp-border bg-bp-surface-subtle/50 p-4">
                <p className="text-xs text-bp-text-secondary">Outstanding Supplier Payables</p>
                <p className="mt-1 font-display text-xl font-bold text-bp-primary">
                  {formatINR(data.finance.outstandingPayablesPaise)}
                </p>
              </div>
            </div>
          </Card>
        </div>
      ) : tab === 'inventory' ? (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard
              title="Current Stock Units"
              value={String(data.inventory.currentStockUnits)}
              icon={<Boxes className="h-4 w-4" />}
            />
            <StatCard
              title="Stock Valuation (Cost)"
              value={formatINR(data.inventory.stockValuationPaise)}
              icon={<IndianRupee className="h-4 w-4" />}
            />
            <StatCard
              title="Low Stock SKUs"
              value={String(data.inventory.lowStockCount)}
              icon={<Boxes className="h-4 w-4" />}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Fast-Moving Products</CardTitle>
                  <CardSubtitle>Highest units sold</CardSubtitle>
                </div>
              </CardHeader>
              <CategorySalesBarChart
                data={data.inventory.fastMoving.map((f) => ({
                  category: f.name.slice(0, 14),
                  salesPaise: f.revenuePaise,
                }))}
              />
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Dead Stock (0 Sales in Period)</CardTitle>
                  <CardSubtitle>Items with stock on hand and zero movement</CardSubtitle>
                </div>
              </CardHeader>
              <DataTable
                data={data.inventory.deadStock}
                keyExtractor={(d) => d.id}
                emptyTitle="No dead stock"
                emptyDescription="All stocked products had sales activity."
                columns={[
                  { key: 'name', header: 'Product', render: (d) => <span className="font-semibold">{d.name}</span> },
                  { key: 'stock', header: 'Qty', align: 'right', render: (d) => d.stock },
                  { key: 'val', header: 'Tied Capital', align: 'right', render: (d) => formatINR(d.valuationPaise) },
                ]}
              />
            </Card>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="rounded-xl border border-bp-border bg-bp-surface p-3 text-xs font-medium text-bp-text-secondary">
            {data.gst.disclaimer}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Taxable Sales"
              value={formatINR(data.gst.taxableSalesPaise)}
              icon={<IndianRupee className="h-4 w-4" />}
            />
            <StatCard
              title="Output GST (CGST+SGST+IGST)"
              value={formatINR(data.gst.totalOutputGstPaise)}
              subtitle={`CGST ${formatINR(data.gst.cgstPaise)} · SGST ${formatINR(data.gst.sgstPaise)} · IGST ${formatINR(data.gst.igstPaise)}`}
            />
            <StatCard
              title="Input GST Credit (Purchases)"
              value={formatINR(data.gst.totalInputGstPaise)}
              subtitle={`Taxable Purchases ${formatINR(data.gst.purchaseTaxablePaise)}`}
            />
            <StatCard
              title="Net GST Liability Estimate"
              value={formatINR(data.gst.netGstPayablePaise)}
              delta={data.gst.netGstPayablePaise >= 0 ? 'Payable' : 'ITC Carryforward'}
              deltaType={data.gst.netGstPayablePaise >= 0 ? 'negative' : 'positive'}
            />
          </div>

          <DataTable
            data={data.gst.hsnSummary}
            keyExtractor={(h) => `${h.hsn}-${h.gstRate}`}
            emptyTitle="No HSN summary rows"
            emptyDescription="Taxable invoices will populate GSTR-1 HSN summary rows."
            columns={[
              { key: 'hsn', header: 'HSN / SAC', render: (h) => <span className="font-mono font-bold">{h.hsn}</span> },
              { key: 'rate', header: 'GST %', align: 'right', render: (h) => `${h.gstRate}%` },
              { key: 'qty', header: 'Qty', align: 'right', render: (h) => h.qty },
              { key: 'taxable', header: 'Taxable', align: 'right', render: (h) => formatINR(h.taxablePaise) },
              { key: 'cgst', header: 'CGST', align: 'right', render: (h) => formatINR(h.cgstPaise) },
              { key: 'sgst', header: 'SGST', align: 'right', render: (h) => formatINR(h.sgstPaise) },
              { key: 'igst', header: 'IGST', align: 'right', render: (h) => formatINR(h.igstPaise) },
            ]}
          />
        </div>
      )}

      {/* Drill-down Transactions Modal */}
      <Modal
        open={drillOpen}
        onClose={() => setDrillOpen(false)}
        title={`Transactions — ${drillTitle}`}
        size="lg"
      >
        {drillLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : drillTxs.length === 0 ? (
          <p className="py-6 text-center text-xs text-bp-text-secondary">No matching invoices.</p>
        ) : (
          <div className="divide-y divide-bp-border max-h-80 overflow-y-auto text-xs tabular-nums">
            {drillTxs.map((tx) => (
              <div key={tx.id} className="py-2.5 flex items-center justify-between gap-3">
                <div>
                  <p className="font-mono font-bold text-bp-primary">{tx.invoiceNo}</p>
                  <p className="text-bp-text-secondary">
                    {tx.customerName} · {new Date(tx.issuedAt).toLocaleDateString('en-IN')}
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <Badge variant={tx.status === 'Paid' ? 'success' : 'warning'}>{tx.status}</Badge>
                  <span className="font-display font-bold text-bp-text">
                    {formatINR(tx.totalPaise)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
