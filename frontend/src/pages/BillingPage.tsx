import { useCallback, useEffect, useState } from 'react';
import { Check, CreditCard, Sparkles } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  CardSubtitle,
  CardTitle,
  DataTable,
  ErrorState,
  FilterPills,
  Skeleton,
  toast,
} from '@/components/ui';
import { api, getApiErrorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatINR } from '@/lib/format';
import { useAuthStore } from '@/stores/authStore';

interface PlanItem {
  slug: 'free' | 'starter' | 'professional' | 'enterprise';
  name: string;
  monthlyPricePaise: number;
  annualPricePaise: number;
  limits: {
    maxBranches: number;
    maxEmployees: number;
    maxProducts: number;
    maxInvoicesPerMonth: number;
  };
}

interface SubscriptionContextData {
  subscription: {
    planSlug: string;
    billingCycle: 'monthly' | 'annual';
    status: string;
    trialEndsAt: string | null;
    currentPeriodEnd: string;
    pendingCheckout: { intentId: string; planSlug: string; amountPaise: number } | null;
    history: Array<{
      event: string;
      planSlug: string;
      billingCycle: string;
      amountPaise: number;
      date: string;
      note?: string;
    }>;
  };
  currentPlan: PlanItem;
  usage: {
    branchesCount: number;
    employeesCount: number;
    productsCount: number;
    invoicesThisMonth: number;
  };
  plans: PlanItem[];
}

export function BillingPage() {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const [data, setData] = useState<SubscriptionContextData | null>(null);
  const [cycle, setCycle] = useState<'monthly' | 'annual'>('monthly');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSubscription = useCallback(async () => {
    if (!activeBusinessId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/businesses/${activeBusinessId}/subscription`);
      setData(res.data.data as SubscriptionContextData);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load subscription'));
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId]);

  useEffect(() => {
    void loadSubscription();
  }, [loadSubscription]);

  const handleSelectPlan = async (planSlug: PlanItem['slug']) => {
    if (!activeBusinessId) return;
    try {
      const res = await api.post(`/businesses/${activeBusinessId}/subscription/checkout`, {
        planSlug,
        billingCycle: cycle,
      });
      const out = res.data.data;
      if (out.status === 'downgraded_to_free') {
        toast('Downgraded to Free plan', { variant: 'info' });
      } else {
        toast(`Checkout intent ${out.intentId} created`, {
          description: 'Plan activates automatically once verified payment webhook is received.',
          variant: 'info',
        });
      }
      await loadSubscription();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-48 w-full rounded-[20px]" />
      </div>
    );
  }

  if (error || !data) {
    return <ErrorState description={error ?? 'Unavailable'} onRetry={() => void loadSubscription()} />;
  }

  const fmtLimit = (val: number) => (val === -1 ? 'Unlimited' : String(val));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-bp-text">
            Subscription &amp; Usage
          </h1>
          <p className="text-sm text-bp-text-secondary">
            Manage your BillPro plan, usage limits, and verified billing history.
          </p>
        </div>
        <FilterPills
          value={cycle}
          onChange={(v) => setCycle(v as 'monthly' | 'annual')}
          options={[
            { label: 'Monthly', value: 'monthly' },
            { label: 'Annual (Save 17%)', value: 'annual' },
          ]}
        />
      </div>

      {/* Current Plan & Usage */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-bp-primary-light text-bp-primary">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <CardTitle>{data.currentPlan.name} Plan</CardTitle>
              <CardSubtitle>
                Status: <span className="capitalize font-semibold">{data.subscription.status}</span> ·
                Renews {new Date(data.subscription.currentPeriodEnd).toLocaleDateString('en-IN')}
              </CardSubtitle>
            </div>
          </div>
          <Badge variant="primary">{data.subscription.billingCycle}</Badge>
        </CardHeader>

        {data.subscription.pendingCheckout && (
          <div className="mb-4 rounded-xl border border-bp-warning/40 bg-bp-warning-soft/40 p-3 text-xs">
            Pending checkout intent{' '}
            <span className="font-mono font-bold">{data.subscription.pendingCheckout.intentId}</span>{' '}
            for <span className="font-semibold capitalize">{data.subscription.pendingCheckout.planSlug}</span>{' '}
            — awaiting verified server-side payment webhook confirmation.
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl border border-bp-border bg-bp-surface-subtle/50 p-3">
            <p className="text-bp-text-secondary">Branches</p>
            <p className="mt-1 font-display text-base font-bold">
              {data.usage.branchesCount} / {fmtLimit(data.currentPlan.limits.maxBranches)}
            </p>
          </div>
          <div className="rounded-xl border border-bp-border bg-bp-surface-subtle/50 p-3">
            <p className="text-bp-text-secondary">Employees</p>
            <p className="mt-1 font-display text-base font-bold">
              {data.usage.employeesCount} / {fmtLimit(data.currentPlan.limits.maxEmployees)}
            </p>
          </div>
          <div className="rounded-xl border border-bp-border bg-bp-surface-subtle/50 p-3">
            <p className="text-bp-text-secondary">Products</p>
            <p className="mt-1 font-display text-base font-bold">
              {data.usage.productsCount} / {fmtLimit(data.currentPlan.limits.maxProducts)}
            </p>
          </div>
          <div className="rounded-xl border border-bp-border bg-bp-surface-subtle/50 p-3">
            <p className="text-bp-text-secondary">Invoices (Month)</p>
            <p className="mt-1 font-display text-base font-bold">
              {data.usage.invoicesThisMonth} / {fmtLimit(data.currentPlan.limits.maxInvoicesPerMonth)}
            </p>
          </div>
        </div>
      </Card>

      {/* Plans Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {data.plans.map((p) => {
          const isCurrent = p.slug === data.subscription.planSlug;
          const price = cycle === 'annual' ? p.annualPricePaise : p.monthlyPricePaise;
          return (
            <Card
              key={p.slug}
              className={cn(
                'flex flex-col justify-between gap-4',
                isCurrent && 'border-bp-primary ring-1 ring-bp-primary/30',
              )}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-bold text-bp-text">{p.name}</h3>
                  {isCurrent && <Badge variant="primary">Current</Badge>}
                </div>
                <p className="font-display text-2xl font-extrabold text-bp-text tabular-nums">
                  {formatINR(price, { hideDecimalsIfWhole: true })}
                  <span className="text-xs font-normal text-bp-text-secondary">
                    /{cycle === 'annual' ? 'yr' : 'mo'}
                  </span>
                </p>
                <ul className="space-y-1.5 text-xs text-bp-text-secondary">
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 text-bp-success" />
                    {fmtLimit(p.limits.maxBranches)} Branches
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 text-bp-success" />
                    {fmtLimit(p.limits.maxEmployees)} Employees
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 text-bp-success" />
                    {fmtLimit(p.limits.maxProducts)} Products
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 text-bp-success" />
                    {fmtLimit(p.limits.maxInvoicesPerMonth)} Invoices / mo
                  </li>
                </ul>
              </div>

              <Button
                variant={isCurrent ? 'outline' : 'primary'}
                fullWidth
                disabled={isCurrent}
                leftIcon={<CreditCard className="h-3.5 w-3.5" />}
                onClick={() => void handleSelectPlan(p.slug)}
              >
                {isCurrent ? 'Active Plan' : p.slug === 'free' ? 'Downgrade' : 'Upgrade'}
              </Button>
            </Card>
          );
        })}
      </div>

      {/* Billing History */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Subscription &amp; Billing History</CardTitle>
          </div>
        </CardHeader>
        <DataTable
          data={data.subscription.history}
          keyExtractor={(h, ) => `${h.date}-${h.event}`}
          columns={[
            { key: 'date', header: 'Date', render: (h) => new Date(h.date).toLocaleString('en-IN') },
            { key: 'event', header: 'Event', render: (h) => <Badge variant="primary">{h.event.replace('_', ' ')}</Badge> },
            { key: 'plan', header: 'Plan', render: (h) => <span className="capitalize font-semibold">{h.planSlug} ({h.billingCycle})</span> },
            { key: 'amt', header: 'Amount', align: 'right', render: (h) => formatINR(h.amountPaise) },
          ]}
        />
      </Card>
    </div>
  );
}
