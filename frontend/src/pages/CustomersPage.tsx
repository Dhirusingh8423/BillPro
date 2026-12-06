import { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  Upload,
  UserPlus,
} from 'lucide-react';
import {
  Badge,
  Button,
  DataTable,
  Drawer,
  ErrorState,
  FilterPills,
  IconButton,
  Input,
  Modal,
  SearchInput,
  Select,
  Skeleton,
  Switch,
  Textarea,
  toast,
  type ColumnDef,
} from '@/components/ui';
import { api, getApiErrorMessage } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { useAuthStore } from '@/stores/authStore';

interface CustomerItem {
  id: string;
  name: string;
  phone: string;
  email: string;
  type: 'B2B' | 'B2C';
  category: 'Regular' | 'Wholesale' | 'VIP' | 'Corporate';
  gstin: string;
  billingAddress: { line1?: string; city?: string; state?: string; pincode?: string };
  shippingAddress: { line1?: string; city?: string; state?: string; pincode?: string };
  city: string;
  creditLimitPaise: number;
  openingBalancePaise: number;
  totalSpentPaise: number;
  outstandingPaise: number;
  ordersCount: number;
  notes: string;
}

interface CustomerStatementData {
  customer: {
    id: string;
    name: string;
    phone: string;
    gstin: string;
    creditLimitPaise: number;
    outstandingPaise: number;
    totalSpentPaise: number;
  };
  invoices: Array<{
    id: string;
    invoiceNo: string;
    issuedAt: string;
    totalPaise: number;
    paidPaise: number;
    status: string;
  }>;
  payments: Array<{
    id: string;
    invoiceNo: string;
    amountPaise: number;
    mode: string;
    paidAt: string;
  }>;
  ledger: Array<{
    id: string;
    entryType: string;
    referenceNo: string;
    debitPaise: number;
    creditPaise: number;
    balanceAfterPaise: number;
    note: string;
    entryDate: string;
  }>;
}

export function CustomersPage() {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const [customers, setCustomers] = useState<CustomerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [hasOutstanding, setHasOutstanding] = useState(false);

  // Add/Edit Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerItem | null>(null);
  const [form, setForm] = useState({
    name: '',
    phone: '',
    email: '',
    type: 'B2B' as 'B2B' | 'B2C',
    category: 'Regular' as CustomerItem['category'],
    gstin: '',
    billingLine1: '',
    billingCity: '',
    billingState: '',
    billingPincode: '',
    shippingLine1: '',
    shippingCity: '',
    creditLimitRupees: '0',
    openingBalanceRupees: '0',
    notes: '',
  });

  // Statement Modal
  const [statementOpen, setStatementOpen] = useState(false);
  const [statement, setStatement] = useState<CustomerStatementData | null>(null);
  const [statementLoading, setStatementLoading] = useState(false);

  const loadCustomers = useCallback(async () => {
    if (!activeBusinessId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/businesses/${activeBusinessId}/customers`, {
        params: {
          ...(search.trim() ? { search: search.trim() } : {}),
          ...(typeFilter !== 'All' ? { type: typeFilter } : {}),
          ...(categoryFilter !== 'All' ? { category: categoryFilter } : {}),
          ...(hasOutstanding ? { hasOutstanding: 'true' } : {}),
        },
      });
      setCustomers(res.data.data.customers as CustomerItem[]);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load customers'));
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId, search, typeFilter, categoryFilter, hasOutstanding]);

  useEffect(() => {
    void loadCustomers();
  }, [loadCustomers]);

  const typePills = useMemo(
    () => [
      { label: 'All', value: 'All', count: customers.length },
      { label: 'B2B', value: 'B2B', count: customers.filter((c) => c.type === 'B2B').length },
      { label: 'B2C', value: 'B2C', count: customers.filter((c) => c.type === 'B2C').length },
    ],
    [customers],
  );

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      phone: '',
      email: '',
      type: 'B2B',
      category: 'Regular',
      gstin: '',
      billingLine1: '',
      billingCity: '',
      billingState: '',
      billingPincode: '',
      shippingLine1: '',
      shippingCity: '',
      creditLimitRupees: '0',
      openingBalanceRupees: '0',
      notes: '',
    });
    setDrawerOpen(true);
  };

  const openEdit = (c: CustomerItem) => {
    setEditing(c);
    setForm({
      name: c.name,
      phone: c.phone,
      email: c.email,
      type: c.type,
      category: c.category,
      gstin: c.gstin,
      billingLine1: c.billingAddress.line1 ?? '',
      billingCity: c.billingAddress.city ?? c.city,
      billingState: c.billingAddress.state ?? '',
      billingPincode: c.billingAddress.pincode ?? '',
      shippingLine1: c.shippingAddress.line1 ?? '',
      shippingCity: c.shippingAddress.city ?? '',
      creditLimitRupees: (c.creditLimitPaise / 100).toFixed(2),
      openingBalanceRupees: (c.openingBalancePaise / 100).toFixed(2),
      notes: c.notes,
    });
    setDrawerOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusinessId) return;

    const payload = {
      name: form.name,
      phone: form.phone,
      email: form.email || undefined,
      type: form.type,
      category: form.category,
      gstin: form.gstin || undefined,
      billingAddress: {
        line1: form.billingLine1 || undefined,
        city: form.billingCity || undefined,
        state: form.billingState || undefined,
        pincode: form.billingPincode || undefined,
      },
      shippingAddress: {
        line1: form.shippingLine1 || form.billingLine1 || undefined,
        city: form.shippingCity || form.billingCity || undefined,
      },
      city: form.billingCity || undefined,
      creditLimitPaise: Math.round(Number(form.creditLimitRupees || 0) * 100),
      notes: form.notes || undefined,
      ...(editing
        ? {}
        : { openingBalancePaise: Math.round(Number(form.openingBalanceRupees || 0) * 100) }),
    };

    try {
      if (editing) {
        await api.patch(`/businesses/${activeBusinessId}/customers/${editing.id}`, payload);
        toast('Customer updated', { variant: 'success' });
      } else {
        await api.post(`/businesses/${activeBusinessId}/customers`, payload);
        toast('Customer created', { variant: 'success' });
      }
      setDrawerOpen(false);
      await loadCustomers();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const openStatement = async (c: CustomerItem) => {
    if (!activeBusinessId) return;
    setStatementOpen(true);
    setStatementLoading(true);
    try {
      const res = await api.get(`/businesses/${activeBusinessId}/customers/${c.id}/statement`);
      setStatement(res.data.data as CustomerStatementData);
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
      setStatementOpen(false);
    } finally {
      setStatementLoading(false);
    }
  };

  const handleExportExcel = () => {
    const rows = customers.map((c) => ({
      Name: c.name,
      Phone: c.phone,
      Email: c.email,
      Type: c.type,
      Category: c.category,
      GSTIN: c.gstin,
      City: c.city,
      CreditLimitINR: (c.creditLimitPaise / 100).toFixed(2),
      OutstandingINR: (c.outstandingPaise / 100).toFixed(2),
      TotalSpentINR: (c.totalSpentPaise / 100).toFixed(2),
    }));
    const sheet = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, 'Customers');
    XLSX.writeFile(wb, 'billpro-customers.xlsx');
    toast('Exported customers to Excel', { variant: 'success' });
  };

  const handleImportExcel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeBusinessId) return;
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const wb = XLSX.read(evt.target?.result, { type: 'array' });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
        const mapped = rawRows.map((r) => ({
          name: String(r.Name ?? r.name ?? ''),
          phone: String(r.Phone ?? r.phone ?? ''),
          email: r.Email || r.email ? String(r.Email ?? r.email) : undefined,
          type: (String(r.Type ?? r.type ?? 'B2C') === 'B2B' ? 'B2B' : 'B2C') as 'B2B' | 'B2C',
          gstin: r.GSTIN || r.gstin ? String(r.GSTIN ?? r.gstin) : undefined,
          city: r.City || r.city ? String(r.City ?? r.city) : undefined,
        }));
        const res = await api.post(`/businesses/${activeBusinessId}/customers/import`, {
          rows: mapped,
        });
        const { importedCount, skippedDuplicates } = res.data.data as {
          importedCount: number;
          skippedDuplicates: unknown[];
        };
        toast(
          `Imported ${importedCount} customers (${skippedDuplicates.length} duplicates skipped)`,
          { variant: 'success' },
        );
        await loadCustomers();
      } catch (err) {
        toast(getApiErrorMessage(err, 'Excel import failed'), { variant: 'error' });
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  const columns: ColumnDef<CustomerItem>[] = [
    {
      key: 'name',
      header: 'Customer',
      render: (c) => (
        <div>
          <p className="font-semibold text-bp-text">{c.name}</p>
          <p className="text-xs text-bp-text-secondary">
            {c.phone} {c.city ? `· ${c.city}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Segment / GSTIN',
      render: (c) => (
        <div className="flex flex-col items-start gap-1">
          <div className="flex items-center gap-1.5">
            <Badge variant={c.type === 'B2B' ? 'primary' : 'default'}>{c.type}</Badge>
            <Badge variant="default">{c.category}</Badge>
          </div>
          {c.gstin && <span className="font-mono text-[11px] text-bp-text-secondary">{c.gstin}</span>}
        </div>
      ),
    },
    {
      key: 'credit',
      header: 'Credit Limit',
      align: 'right',
      render: (c) => (
        <span className="text-xs text-bp-text-secondary">
          {c.creditLimitPaise > 0 ? formatINR(c.creditLimitPaise) : '—'}
        </span>
      ),
    },
    {
      key: 'outstanding',
      header: 'Outstanding',
      align: 'right',
      render: (c) =>
        c.outstandingPaise > 0 ? (
          <Badge variant="warning">{formatINR(c.outstandingPaise)}</Badge>
        ) : (
          <span className="text-xs font-semibold text-bp-success">Settled</span>
        ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (c) => (
        <div className="inline-flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<FileText className="h-3.5 w-3.5" />}
            onClick={(e) => {
              e.stopPropagation();
              void openStatement(c);
            }}
          >
            Ledger
          </Button>
          <IconButton
            size="sm"
            variant="ghost"
            aria-label={`Edit ${c.name}`}
            onClick={(e) => {
              e.stopPropagation();
              openEdit(c);
            }}
          >
            <Edit3 className="h-4 w-4" />
          </IconButton>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-bp-text">
            Customers (CRM)
          </h1>
          <p className="text-sm text-bp-text-secondary">
            B2B/B2C profiles, credit limits, GSTINs, Excel import/export, and customer ledgers.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex h-10 items-center gap-2 rounded-[12px] border border-bp-border-strong bg-bp-surface px-3.5 text-xs font-semibold text-bp-text hover:bg-bp-surface-subtle cursor-pointer">
            <Upload className="h-3.5 w-3.5 text-bp-primary" />
            <span>Import Excel</span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleImportExcel}
              className="hidden"
            />
          </label>
          <Button
            variant="outline"
            leftIcon={<Download className="h-4 w-4" />}
            onClick={handleExportExcel}
          >
            Export Excel
          </Button>
          <Button leftIcon={<UserPlus className="h-4 w-4" />} onClick={openCreate}>
            Add Customer
          </Button>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <FilterPills options={typePills} value={typeFilter} onChange={setTypeFilter} />
        <div className="flex flex-wrap items-center gap-3">
          <Select
            aria-label="Category filter"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            options={[
              { label: 'All Categories', value: 'All' },
              { label: 'Regular', value: 'Regular' },
              { label: 'Wholesale', value: 'Wholesale' },
              { label: 'VIP', value: 'VIP' },
              { label: 'Corporate', value: 'Corporate' },
            ]}
          />
          <Switch
            checked={hasOutstanding}
            onChange={setHasOutstanding}
            label="With dues"
          />
          <div className="w-full sm:w-64">
            <SearchInput
              placeholder="Search name, phone, GSTIN..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClear={() => setSearch('')}
            />
          </div>
        </div>
      </div>

      {error ? (
        <ErrorState description={error} onRetry={() => void loadCustomers()} />
      ) : (
        <DataTable
          data={customers}
          columns={columns}
          loading={loading}
          keyExtractor={(c) => c.id}
          onRowClick={(c) => void openStatement(c)}
          emptyTitle="No customers found"
          emptyDescription="Add a customer manually or import from an Excel spreadsheet."
          mobileRender={(c) => (
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-bp-text">{c.name}</p>
                <p className="text-xs text-bp-text-secondary">
                  {c.phone} · {c.type}
                </p>
              </div>
              <div className="text-right shrink-0">
                <Badge variant={c.outstandingPaise > 0 ? 'warning' : 'success'}>
                  {c.outstandingPaise > 0 ? formatINR(c.outstandingPaise) : 'Settled'}
                </Badge>
              </div>
            </div>
          )}
        />
      )}

      {/* Add / Edit Customer Drawer */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Add Customer'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDrawerOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="customer-form">
              {editing ? 'Save Changes' : 'Create Customer'}
            </Button>
          </>
        }
      >
        <form id="customer-form" onSubmit={handleSave} className="space-y-4">
          <Input
            label="Customer / Business Name"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input
              label="Phone"
              required
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
            <Input
              label="Email"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Select
              label="Type"
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value as 'B2B' | 'B2C' })}
              options={[
                { label: 'B2B (GSTIN)', value: 'B2B' },
                { label: 'B2C (Retail)', value: 'B2C' },
              ]}
            />
            <Select
              label="Category"
              value={form.category}
              onChange={(e) =>
                setForm({ ...form, category: e.target.value as CustomerItem['category'] })
              }
              options={[
                { label: 'Regular', value: 'Regular' },
                { label: 'Wholesale', value: 'Wholesale' },
                { label: 'VIP', value: 'VIP' },
                { label: 'Corporate', value: 'Corporate' },
              ]}
            />
          </div>
          <Input
            label="GSTIN (Optional)"
            value={form.gstin}
            onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input
              label="Credit Limit (₹)"
              type="number"
              value={form.creditLimitRupees}
              onChange={(e) => setForm({ ...form, creditLimitRupees: e.target.value })}
            />
            {!editing && (
              <Input
                label="Opening Balance (₹)"
                type="number"
                value={form.openingBalanceRupees}
                onChange={(e) => setForm({ ...form, openingBalanceRupees: e.target.value })}
              />
            )}
          </div>
          <Input
            label="Billing Address"
            value={form.billingLine1}
            onChange={(e) => setForm({ ...form, billingLine1: e.target.value })}
          />
          <div className="grid grid-cols-3 gap-2.5">
            <Input
              label="City"
              value={form.billingCity}
              onChange={(e) => setForm({ ...form, billingCity: e.target.value })}
            />
            <Input
              label="State"
              value={form.billingState}
              onChange={(e) => setForm({ ...form, billingState: e.target.value })}
            />
            <Input
              label="Pincode"
              value={form.billingPincode}
              onChange={(e) => setForm({ ...form, billingPincode: e.target.value })}
            />
          </div>
          <Input
            label="Shipping Address (Optional)"
            value={form.shippingLine1}
            onChange={(e) => setForm({ ...form, shippingLine1: e.target.value })}
          />
          <Textarea
            label="Notes"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
        </form>
      </Drawer>

      {/* Customer Statement & Ledger Modal */}
      <Modal
        open={statementOpen}
        onClose={() => setStatementOpen(false)}
        title={statement ? `Customer Statement — ${statement.customer.name}` : 'Customer Statement'}
        size="lg"
      >
        {statementLoading || !statement ? (
          <Skeleton className="h-48 w-full" />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3 rounded-[16px] border border-bp-border bg-bp-surface-subtle/60 p-4 text-xs tabular-nums">
              <div>
                <p className="text-bp-text-secondary">Outstanding Receivable</p>
                <p className="mt-0.5 font-display text-base font-bold text-bp-warning">
                  {formatINR(statement.customer.outstandingPaise)}
                </p>
              </div>
              <div>
                <p className="text-bp-text-secondary">Total Billed</p>
                <p className="mt-0.5 font-display text-base font-bold text-bp-text">
                  {formatINR(statement.customer.totalSpentPaise)}
                </p>
              </div>
              <div>
                <p className="text-bp-text-secondary">Credit Limit</p>
                <p className="mt-0.5 font-display text-base font-bold text-bp-text">
                  {formatINR(statement.customer.creditLimitPaise)}
                </p>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-bp-text-secondary mb-2 flex items-center gap-1.5">
                <FileSpreadsheet className="h-3.5 w-3.5 text-bp-primary" />
                Ledger Entries ({statement.ledger.length})
              </h4>
              {statement.ledger.length === 0 ? (
                <p className="text-xs text-bp-text-secondary py-4 text-center">
                  No ledger entries recorded yet.
                </p>
              ) : (
                <div className="divide-y divide-bp-border max-h-60 overflow-y-auto rounded-xl border border-bp-border px-3">
                  {statement.ledger.map((l) => (
                    <div key={l.id} className="py-2.5 flex items-center justify-between text-xs tabular-nums">
                      <div>
                        <p className="font-semibold text-bp-text capitalize">
                          {l.entryType.replace('_', ' ')} {l.referenceNo ? `· ${l.referenceNo}` : ''}
                        </p>
                        <p className="text-[11px] text-bp-text-secondary">
                          {new Date(l.entryDate).toLocaleDateString('en-IN')} {l.note ? `· ${l.note}` : ''}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-bp-text">
                          {l.debitPaise > 0 ? `+${formatINR(l.debitPaise)}` : `-${formatINR(l.creditPaise)}`}
                        </p>
                        <p className="text-[11px] text-bp-text-secondary">
                          Bal {formatINR(l.balanceAfterPaise)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
