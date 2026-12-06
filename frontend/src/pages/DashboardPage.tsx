import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Clock,
  CreditCard,
  Database,
  FilePlus2,
  IndianRupee,
  Package,
  PackagePlus,
  Receipt,
  ShoppingBag,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  CardSubtitle,
  CardTitle,
  CategorySalesBarChart,
  EmptyState,
  ErrorState,
  FilterPills,
  FintechHeroCard,
  PaymentMixDonut,
  RevenueAreaChart,
  StatCard,
  StatCardSkeleton,
  TableSkeleton,
  toast,
} from '@/components/ui';
import { api, getApiErrorMessage } from '@/lib/api';
import { formatCompactINR, formatINR } from '@/lib/format';
import { useAuthStore } from '@/stores/authStore';

type DatePreset =
  | 'today'
  | 'yesterday'
  | 'last_7_days'
  | 'last_30_days'
  | 'this_month'
  | 'previous_month'
  | 'custom';

interface DashboardData {
  kpis: {
    totalSalesPaise: number;
    totalGstPaise: number;
    todayRevenuePaise: number;
    monthlyRevenuePaise: number;
    totalInvoices: number;
    outstandingPaymentsPaise: number;
    outstandingInvoicesCount: number;
    totalCustomers: number;
    totalProducts: number;
    lowStockCount: number;
  };
  revenueSeries: Array<{ label: string; revenuePaise: number; expensesPaise: number }>;
  salesAnalytics: {
    paymentMix: Array<{ name: string; amountPaise: number; count: number; color: string }>;
    categorySales: Array<{ category: string; salesPaise: number }>;
  };
  paymentActivity: {
    settledPaise: number;
    settledCount: number;
    pendingPaise: number;
    pendingCount: number;
  };
  lowStockAlerts: Array<{
    id: string;
    name: string;
    sku: string;
    stock: number;
    threshold: number;
    unit: string;
  }>;
  topSellingProducts: Array<{
    name: string;
    category: string;
    unitsSold: number;
    revenuePaise: number;
  }>;
  recentInvoices: Array<{
    id: string;
    invoiceNo: string;
    customerName: string;
    issuedAt: string;
    paymentMode: string;
    gstPaise: number;
    totalPaise: number;
    status: 'Paid' | 'Pending' | 'Overdue' | 'Draft';
  }>;
  recentTransactions: Array<{
    id: string;
    invoiceNo: string;
    customerName: string;
    amountPaise: number;
    mode: string;
    status: string;
    paidAt: string;
  }>;
  upcomingPaymentReminders: Array<{
    id: string;
    invoiceNo: string;
    customerName: string;
    dueAt: string;
    duePaise: number;
    status: string;
  }>;
}

const presetOptions: Array<{ label: string; value: DatePreset }> = [
  { label: 'Today', value: 'today' },
  { label: 'Yesterday', value: 'yesterday' },
  { label: 'Last 7 days', value: 'last_7_days' },
  { label: 'Last 30 days', value: 'last_30_days' },
  { label: 'This month', value: 'this_month' },
  { label: 'Previous month', value: 'previous_month' },
  { label: 'Custom', value: 'custom' },
];

export function DashboardPage() {
  const navigate = useNavigate();
  const { activeBusinessId, activeBranchId, memberships, fetchBranches } = useAuthStore();

  const [preset, setPreset] = useState<DatePreset>('last_7_days');
  const [startDate, setStartDate] = useState(() =>
    new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10),
  );
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));

  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const activeBusiness = memberships.find((m) => m.businessId === activeBusinessId);

  const loadDashboard = useCallback(async () => {
    if (!activeBusinessId) return;
    setLoading(true);
    setError(null);
    try {
      const params: Record<string, string> = {
        preset,
        branchId: activeBranchId,
      };
      if (preset === 'custom') {
        params.startDate = startDate;
        params.endDate = endDate;
      }
      const res = await api.get(`/businesses/${activeBusinessId}/dashboard`, { params });
      setData(res.data.data as DashboardData);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load dashboard telemetry'));
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId, activeBranchId, preset, startDate, endDate]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleDevSeed = async () => {
    if (!activeBusinessId) return;
    setSeeding(true);
    try {
      await api.post(`/businesses/${activeBusinessId}/dev-seed`);
      await fetchBranches(activeBusinessId);
      await loadDashboard();
      toast('Sample tenant records created in MongoDB', { variant: 'success' });
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    } finally {
      setSeeding(false);
    }
  };

  const formatShortDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });

  return (
    <div className="space-y-6">
      {/* Page Title & Date Filter Bar */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl sm:text-[1.75rem] font-extrabold tracking-tight text-bp-text">
              {activeBusiness?.businessName ?? 'Business'} Overview
            </h1>
            <p className="text-sm text-bp-text-secondary">
              Live tenant-scoped revenue, GST collections, inventory alerts, and payment activity.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            {import.meta.env.DEV &&
              data &&
              data.kpis.totalInvoices === 0 &&
              data.kpis.totalProducts === 0 && (
                <Button
                  variant="soft"
                  size="sm"
                  loading={seeding}
                  leftIcon={<Database className="h-3.5 w-3.5" />}
                  onClick={() => void handleDevSeed()}
                >
                  Seed Sample Data (Dev)
                </Button>
              )}
            <Button leftIcon={<ShoppingBag className="h-4 w-4" />} onClick={() => navigate('/pos')}>
              Open POS
            </Button>
          </div>
        </div>

        {/* Date Filter Pills + Custom Range Inputs */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-[18px] border border-bp-border bg-bp-surface p-3 shadow-[var(--bp-shadow-sm)]">
          <FilterPills
            options={presetOptions}
            value={preset}
            onChange={(val) => setPreset(val as DatePreset)}
          />
          {preset === 'custom' && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Calendar className="h-4 w-4 text-bp-primary" />
              <input
                type="date"
                aria-label="Start date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="h-8 rounded-lg border border-bp-border bg-bp-surface-subtle px-2.5 text-xs text-bp-text"
              />
              <span className="text-bp-text-secondary">to</span>
              <input
                type="date"
                aria-label="End date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="h-8 rounded-lg border border-bp-border bg-bp-surface-subtle px-2.5 text-xs text-bp-text"
              />
            </div>
          )}
        </div>
      </div>

      {error ? (
        <ErrorState
          title="Could not load dashboard metrics"
          description={error}
          onRetry={() => void loadDashboard()}
        />
      ) : loading || !data ? (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </div>
          <TableSkeleton rows={5} />
        </div>
      ) : (
        <>
          {/* Hero Balance Card + Core KPIs */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div className="xl:col-span-5">
              <FintechHeroCard
                label="Total Sales (Selected Range)"
                amount={formatINR(data.kpis.totalSalesPaise)}
                sublabel={`${data.kpis.totalInvoices} invoices · Output GST ${formatINR(data.kpis.totalGstPaise)}`}
                badgeText={activeBranchId === 'all' ? 'All Branches' : 'Branch Filtered'}
                actions={[
                  {
                    label: 'New POS Bill',
                    icon: <ShoppingBag className="h-3.5 w-3.5" />,
                    onClick: () => navigate('/pos'),
                  },
                  {
                    label: 'GST Invoice',
                    icon: <FilePlus2 className="h-3.5 w-3.5" />,
                    onClick: () => navigate('/invoices'),
                  },
                  {
                    label: 'Add Product',
                    icon: <PackagePlus className="h-3.5 w-3.5" />,
                    onClick: () => navigate('/products'),
                  },
                  {
                    label: 'Add Customer',
                    icon: <UserPlus className="h-3.5 w-3.5" />,
                    onClick: () => navigate('/customers'),
                  },
                ]}
                footerItems={[
                  {
                    label: "Today's Revenue",
                    value: formatCompactINR(data.kpis.todayRevenuePaise),
                  },
                  {
                    label: 'Monthly Revenue',
                    value: formatCompactINR(data.kpis.monthlyRevenuePaise),
                  },
                  {
                    label: 'Outstanding Due',
                    value: formatCompactINR(data.kpis.outstandingPaymentsPaise),
                  },
                ]}
              />
            </div>

            <div className="xl:col-span-7 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <StatCard
                title="Today's Revenue"
                value={formatINR(data.kpis.todayRevenuePaise, { hideDecimalsIfWhole: true })}
                icon={<IndianRupee className="h-4 w-4" />}
                subtitle="Gross billed today"
              />
              <StatCard
                title="Monthly Revenue"
                value={formatINR(data.kpis.monthlyRevenuePaise, { hideDecimalsIfWhole: true })}
                icon={<TrendingUp className="h-4 w-4" />}
                subtitle="Current calendar month"
              />
              <StatCard
                title="Total Invoices"
                value={String(data.kpis.totalInvoices)}
                icon={<Receipt className="h-4 w-4" />}
                subtitle="Finalized in range"
              />
              <StatCard
                title="Outstanding Payments"
                value={formatINR(data.kpis.outstandingPaymentsPaise, { hideDecimalsIfWhole: true })}
                delta={`${data.kpis.outstandingInvoicesCount} due`}
                deltaType={data.kpis.outstandingPaymentsPaise > 0 ? 'negative' : 'positive'}
                icon={<Wallet className="h-4 w-4" />}
                subtitle="Pending & overdue receivables"
              />
              <StatCard
                title="Total Customers"
                value={String(data.kpis.totalCustomers)}
                icon={<Users className="h-4 w-4" />}
                subtitle="Registered B2B & B2C"
              />
              <StatCard
                title="Products & Low Stock"
                value={`${data.kpis.totalProducts}`}
                delta={
                  data.kpis.lowStockCount > 0 ? `${data.kpis.lowStockCount} low` : 'Healthy'
                }
                deltaType={data.kpis.lowStockCount > 0 ? 'negative' : 'positive'}
                icon={<Package className="h-4 w-4" />}
                subtitle="Active SKUs in catalog"
              />
            </div>
          </div>

          {/* Revenue Chart + Sales Analytics */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-7">
              <CardHeader>
                <div>
                  <CardTitle>Revenue &amp; GST Trend</CardTitle>
                  <CardSubtitle>Daily gross sales vs. GST component</CardSubtitle>
                </div>
                <Badge variant="primary">Live MongoDB</Badge>
              </CardHeader>
              {data.revenueSeries.length === 0 ? (
                <EmptyState
                  title="No revenue data in this range"
                  description="Finalize POS bills or GST invoices to see revenue trends."
                  className="py-10"
                />
              ) : (
                <RevenueAreaChart data={data.revenueSeries} />
              )}
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader>
                <div>
                  <CardTitle>Payment Activity &amp; Mix</CardTitle>
                  <CardSubtitle>
                    Settled: {formatCompactINR(data.paymentActivity.settledPaise)} (
                    {data.paymentActivity.settledCount}) · Pending:{' '}
                    {formatCompactINR(data.paymentActivity.pendingPaise)}
                  </CardSubtitle>
                </div>
                <CreditCard className="h-4 w-4 text-bp-primary" />
              </CardHeader>
              {data.salesAnalytics.paymentMix.length === 0 ? (
                <EmptyState
                  title="No payments recorded"
                  description="Collected UPI, card, and cash payments appear here."
                  className="py-10"
                />
              ) : (
                <PaymentMixDonut data={data.salesAnalytics.paymentMix} />
              )}
            </Card>
          </div>

          {/* Category Analytics + Top Selling Products + Low Stock Alerts */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-4">
              <CardHeader>
                <div>
                  <CardTitle>Sales by Category</CardTitle>
                  <CardSubtitle>Line-item revenue distribution</CardSubtitle>
                </div>
              </CardHeader>
              {data.salesAnalytics.categorySales.length === 0 ? (
                <EmptyState
                  title="No category breakdown"
                  description="Category totals appear once items are billed."
                  className="py-8"
                />
              ) : (
                <CategorySalesBarChart data={data.salesAnalytics.categorySales} />
              )}
            </Card>

            <Card className="lg:col-span-4">
              <CardHeader>
                <div>
                  <CardTitle>Top-Selling Products</CardTitle>
                  <CardSubtitle>Ranked by revenue in range</CardSubtitle>
                </div>
              </CardHeader>
              {data.topSellingProducts.length === 0 ? (
                <EmptyState
                  title="No product sales yet"
                  description="Top-selling SKUs will rank here automatically."
                  className="py-8"
                />
              ) : (
                <div className="space-y-3">
                  {data.topSellingProducts.map((item, idx) => (
                    <div
                      key={item.name}
                      className="flex items-center justify-between gap-3 rounded-xl border border-bp-border bg-bp-surface-subtle/50 px-3 py-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-bp-primary-light text-[11px] font-bold text-bp-primary">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-bp-text">{item.name}</p>
                          <p className="text-[11px] text-bp-text-secondary">
                            {item.category} · {item.unitsSold} units
                          </p>
                        </div>
                      </div>
                      <span className="font-display text-xs font-bold text-bp-text tabular-nums shrink-0">
                        {formatINR(item.revenuePaise, { hideDecimalsIfWhole: true })}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="lg:col-span-4">
              <CardHeader>
                <div>
                  <CardTitle>Low Stock Alerts</CardTitle>
                  <CardSubtitle>SKUs at or below reorder level</CardSubtitle>
                </div>
                <AlertTriangle className="h-4 w-4 text-bp-warning" />
              </CardHeader>
              {data.lowStockAlerts.length === 0 ? (
                <EmptyState
                  title="All stock levels healthy"
                  description="No items are currently below their reorder threshold."
                  className="py-8"
                />
              ) : (
                <div className="space-y-2.5">
                  {data.lowStockAlerts.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-bp-warning/30 bg-bp-warning-soft/35 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-bp-text">{item.name}</p>
                        <p className="font-mono text-[11px] text-bp-text-secondary">{item.sku}</p>
                      </div>
                      <Badge variant="warning">
                        {item.stock} / {item.threshold} {item.unit}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {/* Recent Invoices + Recent Transactions + Upcoming Payment Reminders */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-4">
              <CardHeader>
                <div>
                  <CardTitle>Recent Invoices</CardTitle>
                  <CardSubtitle>Latest generated bills</CardSubtitle>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                  onClick={() => navigate('/invoices')}
                >
                  All
                </Button>
              </CardHeader>
              {data.recentInvoices.length === 0 ? (
                <EmptyState title="No invoices yet" description="Create your first POS bill." className="py-8" />
              ) : (
                <div className="divide-y divide-bp-border">
                  {data.recentInvoices.map((inv) => (
                    <div key={inv.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-bold text-bp-primary">
                            {inv.invoiceNo}
                          </span>
                          <Badge
                            variant={
                              inv.status === 'Paid'
                                ? 'success'
                                : inv.status === 'Pending'
                                  ? 'warning'
                                  : 'danger'
                            }
                          >
                            {inv.status}
                          </Badge>
                        </div>
                        <p className="truncate text-xs font-medium text-bp-text mt-0.5">
                          {inv.customerName}
                        </p>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <p className="text-xs font-bold text-bp-text">{formatINR(inv.totalPaise)}</p>
                        <p className="text-[10px] text-bp-text-secondary">
                          {formatShortDate(inv.issuedAt)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="lg:col-span-4">
              <CardHeader>
                <div>
                  <CardTitle>Recent Transactions</CardTitle>
                  <CardSubtitle>Latest settled payments</CardSubtitle>
                </div>
              </CardHeader>
              {data.recentTransactions.length === 0 ? (
                <EmptyState title="No transactions yet" description="Payments will appear here." className="py-8" />
              ) : (
                <div className="divide-y divide-bp-border">
                  {data.recentTransactions.map((tx) => (
                    <div key={tx.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-bp-text">{tx.customerName}</p>
                        <p className="text-[11px] text-bp-text-secondary">
                          {tx.invoiceNo} · {tx.mode}
                        </p>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <p className="text-xs font-bold text-bp-success">
                          +{formatINR(tx.amountPaise)}
                        </p>
                        <p className="text-[10px] text-bp-text-secondary">
                          {formatShortDate(tx.paidAt)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="lg:col-span-4">
              <CardHeader>
                <div>
                  <CardTitle>Payment Reminders</CardTitle>
                  <CardSubtitle>Upcoming &amp; overdue dues</CardSubtitle>
                </div>
                <Clock className="h-4 w-4 text-bp-primary" />
              </CardHeader>
              {data.upcomingPaymentReminders.length === 0 ? (
                <EmptyState
                  title="No pending dues"
                  description="All invoices are settled."
                  className="py-8"
                />
              ) : (
                <div className="space-y-2.5">
                  {data.upcomingPaymentReminders.map((rem) => (
                    <div
                      key={rem.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-bp-border bg-bp-surface-subtle/50 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-bp-text">
                          {rem.customerName}
                        </p>
                        <p className="text-[11px] text-bp-text-secondary">
                          {rem.invoiceNo} · Due {formatShortDate(rem.dueAt)}
                        </p>
                      </div>
                      <Badge variant={rem.status === 'Overdue' ? 'danger' : 'warning'}>
                        {formatINR(rem.duePaise, { hideDecimalsIfWhole: true })}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
