import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Building2,
  IndianRupee,
  Settings,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  CardTitle,
  DataTable,
  ErrorState,
  FilterPills,
  Input,
  Skeleton,
  StatCard,
  Switch,
  toast,
} from '@/components/ui';
import { api, getApiErrorMessage } from '@/lib/api';
import { formatINR } from '@/lib/format';

interface AdminOverview {
  kpis: {
    totalBusinesses: number;
    activeBusinesses: number;
    activeSubscriptions: number;
    trialBusinesses: number;
    mrrPaise: number;
    arrPaise: number;
  };
  planBreakdown: Array<{ slug: string; name: string; count: number; monthlyPricePaise: number }>;
}

interface AdminBusinessRow {
  id: string;
  name: string;
  businessType: string;
  gstin: string | null;
  ownerName: string;
  ownerEmail: string;
  isActive: boolean;
  planSlug: string;
  subscriptionStatus: string;
}

interface AuditLogRow {
  id: string;
  action: string;
  resourceType: string;
  userEmail: string;
  createdAt: string;
}

export function SuperAdminPage() {
  const [tab, setTab] = useState<'businesses' | 'plans' | 'settings' | 'audit'>('businesses');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [businesses, setBusinesses] = useState<AdminBusinessRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [settings, setSettings] = useState({
    maintenanceMode: false,
    allowNewRegistrations: true,
    defaultTrialDays: 14,
    supportEmail: 'support@billpro.in',
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ovRes, bizRes, setRes, logRes] = await Promise.all([
        api.get('/admin/overview'),
        api.get('/admin/businesses'),
        api.get('/admin/settings'),
        api.get('/admin/audit-logs'),
      ]);
      setOverview(ovRes.data.data);
      setBusinesses(bizRes.data.data.businesses);
      setSettings(setRes.data.data.settings);
      setAuditLogs(logRes.data.data.logs);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Super Admin access required'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const handleToggleSuspend = async (biz: AdminBusinessRow) => {
    try {
      await api.patch(`/admin/businesses/${biz.id}/status`, {
        isActive: !biz.isActive,
        reason: !biz.isActive ? 'Reactivated by Super Admin' : 'Suspended by Super Admin',
      });
      toast(`${biz.name} ${biz.isActive ? 'suspended' : 'reactivated'}`, { variant: 'info' });
      await loadAdminData();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.put('/admin/settings', settings);
      toast('Platform settings updated', { variant: 'success' });
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  if (loading) return <Skeleton className="h-64 w-full rounded-[20px]" />;
  if (error || !overview) {
    return <ErrorState title="Super Admin Console" description={error ?? 'Access denied'} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-bp-text">
            Platform Super Admin
          </h1>
          <p className="text-sm text-bp-text-secondary">
            Global SaaS telemetry, tenant suspensions, plan configuration, and system audit logs.
          </p>
        </div>
        <Badge variant="primary">Platform Admin</Badge>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Businesses"
          value={String(overview.kpis.totalBusinesses)}
          icon={<Building2 className="h-4 w-4" />}
          subtitle={`${overview.kpis.activeBusinesses} active`}
        />
        <StatCard
          title="Active Subscriptions"
          value={String(overview.kpis.activeSubscriptions)}
          icon={<Sparkles className="h-4 w-4" />}
          subtitle={`${overview.kpis.trialBusinesses} on trial`}
        />
        <StatCard
          title="Monthly Recurring Revenue"
          value={formatINR(overview.kpis.mrrPaise)}
          icon={<IndianRupee className="h-4 w-4" />}
          subtitle={`ARR ${formatINR(overview.kpis.arrPaise)}`}
        />
        <StatCard
          title="System Audit Events"
          value={String(auditLogs.length)}
          icon={<Activity className="h-4 w-4" />}
          subtitle="Latest security & billing events"
        />
      </div>

      <FilterPills
        value={tab}
        onChange={(v) => setTab(v as typeof tab)}
        options={[
          { label: 'Businesses', value: 'businesses', count: businesses.length },
          { label: 'Subscription Plans', value: 'plans', count: overview.planBreakdown.length },
          { label: 'Platform Settings', value: 'settings' },
          { label: 'System Audit Logs', value: 'audit', count: auditLogs.length },
        ]}
      />

      {tab === 'businesses' && (
        <DataTable
          data={businesses}
          keyExtractor={(b) => b.id}
          columns={[
            {
              key: 'name',
              header: 'Business',
              render: (b) => (
                <div>
                  <p className="font-semibold text-bp-text">{b.name}</p>
                  <p className="text-xs text-bp-text-secondary">
                    {b.ownerName} ({b.ownerEmail})
                  </p>
                </div>
              ),
            },
            { key: 'plan', header: 'Plan', render: (b) => <Badge variant="primary">{b.planSlug}</Badge> },
            {
              key: 'status',
              header: 'Account',
              render: (b) => (
                <Badge variant={b.isActive ? 'success' : 'danger'}>
                  {b.isActive ? 'Active' : 'Suspended'}
                </Badge>
              ),
            },
            {
              key: 'action',
              header: '',
              align: 'right',
              render: (b) => (
                <Button
                  size="sm"
                  variant={b.isActive ? 'danger' : 'soft'}
                  leftIcon={<ShieldAlert className="h-3.5 w-3.5" />}
                  onClick={() => void handleToggleSuspend(b)}
                >
                  {b.isActive ? 'Suspend' : 'Reactivate'}
                </Button>
              ),
            },
          ]}
        />
      )}

      {tab === 'plans' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {overview.planBreakdown.map((p) => (
            <Card key={p.slug} className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold">{p.name}</h3>
                <Badge variant="primary">{p.count} tenants</Badge>
              </div>
              <p className="text-sm font-semibold text-bp-text-secondary">
                {formatINR(p.monthlyPricePaise)} / month
              </p>
            </Card>
          ))}
        </div>
      )}

      {tab === 'settings' && (
        <Card className="max-w-lg space-y-4">
          <CardHeader>
            <CardTitle>Global Platform Controls</CardTitle>
            <Settings className="h-4 w-4 text-bp-primary" />
          </CardHeader>
          <form onSubmit={handleSaveSettings} className="space-y-4">
            <Switch
              checked={settings.allowNewRegistrations}
              onChange={(v) => setSettings({ ...settings, allowNewRegistrations: v })}
              label="Allow new business registrations"
            />
            <Switch
              checked={settings.maintenanceMode}
              onChange={(v) => setSettings({ ...settings, maintenanceMode: v })}
              label="Maintenance Mode"
            />
            <Input
              label="Default Trial Days"
              type="number"
              value={String(settings.defaultTrialDays)}
              onChange={(e) =>
                setSettings({ ...settings, defaultTrialDays: Number(e.target.value) || 14 })
              }
            />
            <Input
              label="Support Email"
              value={settings.supportEmail}
              onChange={(e) => setSettings({ ...settings, supportEmail: e.target.value })}
            />
            <Button type="submit">Save Platform Settings</Button>
          </form>
        </Card>
      )}

      {tab === 'audit' && (
        <DataTable
          data={auditLogs}
          keyExtractor={(l) => l.id}
          columns={[
            { key: 'time', header: 'Time', render: (l) => new Date(l.createdAt).toLocaleString('en-IN') },
            { key: 'action', header: 'Action', render: (l) => <span className="font-mono text-xs font-bold text-bp-primary">{l.action}</span> },
            { key: 'res', header: 'Resource', render: (l) => l.resourceType },
            { key: 'user', header: 'Actor', render: (l) => l.userEmail },
          ]}
        />
      )}
    </div>
  );
}
