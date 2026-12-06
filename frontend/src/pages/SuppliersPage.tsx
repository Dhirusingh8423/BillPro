import { useCallback, useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  Truck,
  Upload,
} from 'lucide-react';
import {
  Badge,
  Button,
  DataTable,
  Drawer,
  ErrorState,
  IconButton,
  Input,
  Modal,
  SearchInput,
  Skeleton,
  Switch,
  Textarea,
  toast,
  type ColumnDef,
} from '@/components/ui';
import { api, getApiErrorMessage } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { useAuthStore } from '@/stores/authStore';

interface SupplierItem {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  gstin: string;
  address: { line1?: string; city?: string; state?: string; pincode?: string };
  city: string;
  paymentTermsDays: number;
  openingBalancePaise: number;
  totalPurchasedPaise: number;
  outstandingPayablePaise: number;
  ordersCount: number;
  notes: string;
}

interface SupplierStatementData {
  supplier: {
    id: string;
    name: string;
    phone: string;
    gstin: string;
    paymentTermsDays: number;
    outstandingPayablePaise: number;
    totalPurchasedPaise: number;
  };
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

export function SuppliersPage() {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const [suppliers, setSuppliers] = useState<SupplierItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [hasPayable, setHasPayable] = useState(false);

  // Add/Edit Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<SupplierItem | null>(null);
  const [form, setForm] = useState({
    name: '',
    contactPerson: '',
    phone: '',
    email: '',
    gstin: '',
    line1: '',
    city: '',
    state: '',
    pincode: '',
    paymentTermsDays: '30',
    openingBalanceRupees: '0',
    notes: '',
  });

  // Statement Modal
  const [statementOpen, setStatementOpen] = useState(false);
  const [statement, setStatement] = useState<SupplierStatementData | null>(null);
  const [statementLoading, setStatementLoading] = useState(false);

  const loadSuppliers = useCallback(async () => {
    if (!activeBusinessId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/businesses/${activeBusinessId}/suppliers`, {
        params: {
          ...(search.trim() ? { search: search.trim() } : {}),
          ...(hasPayable ? { hasPayable: 'true' } : {}),
        },
      });
      setSuppliers(res.data.data.suppliers as SupplierItem[]);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load suppliers'));
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId, search, hasPayable]);

  useEffect(() => {
    void loadSuppliers();
  }, [loadSuppliers]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      contactPerson: '',
      phone: '',
      email: '',
      gstin: '',
      line1: '',
      city: '',
      state: '',
      pincode: '',
      paymentTermsDays: '30',
      openingBalanceRupees: '0',
      notes: '',
    });
    setDrawerOpen(true);
  };

  const openEdit = (s: SupplierItem) => {
    setEditing(s);
    setForm({
      name: s.name,
      contactPerson: s.contactPerson,
      phone: s.phone,
      email: s.email,
      gstin: s.gstin,
      line1: s.address.line1 ?? '',
      city: s.address.city ?? s.city,
      state: s.address.state ?? '',
      pincode: s.address.pincode ?? '',
      paymentTermsDays: String(s.paymentTermsDays),
      openingBalanceRupees: (s.openingBalancePaise / 100).toFixed(2),
      notes: s.notes,
    });
    setDrawerOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusinessId) return;

    const payload = {
      name: form.name,
      contactPerson: form.contactPerson || undefined,
      phone: form.phone,
      email: form.email || undefined,
      gstin: form.gstin || undefined,
      address: {
        line1: form.line1 || undefined,
        city: form.city || undefined,
        state: form.state || undefined,
        pincode: form.pincode || undefined,
      },
      city: form.city || undefined,
      paymentTermsDays: Number(form.paymentTermsDays || 30),
      notes: form.notes || undefined,
      ...(editing
        ? {}
        : { openingBalancePaise: Math.round(Number(form.openingBalanceRupees || 0) * 100) }),
    };

    try {
      if (editing) {
        await api.patch(`/businesses/${activeBusinessId}/suppliers/${editing.id}`, payload);
        toast('Supplier updated', { variant: 'success' });
      } else {
        await api.post(`/businesses/${activeBusinessId}/suppliers`, payload);
        toast('Supplier created', { variant: 'success' });
      }
      setDrawerOpen(false);
      await loadSuppliers();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const openStatement = async (s: SupplierItem) => {
    if (!activeBusinessId) return;
    setStatementOpen(true);
    setStatementLoading(true);
    try {
      const res = await api.get(`/businesses/${activeBusinessId}/suppliers/${s.id}/statement`);
      setStatement(res.data.data as SupplierStatementData);
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
      setStatementOpen(false);
    } finally {
      setStatementLoading(false);
    }
  };

  const handleExportExcel = () => {
    const rows = suppliers.map((s) => ({
      Name: s.name,
      ContactPerson: s.contactPerson,
      Phone: s.phone,
      Email: s.email,
      GSTIN: s.gstin,
      City: s.city,
      PaymentTermsDays: s.paymentTermsDays,
      OutstandingPayableINR: (s.outstandingPayablePaise / 100).toFixed(2),
    }));
    const sheet = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, 'Suppliers');
    XLSX.writeFile(wb, 'billpro-suppliers.xlsx');
    toast('Exported suppliers to Excel', { variant: 'success' });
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
          contactPerson: r.ContactPerson ? String(r.ContactPerson) : undefined,
          phone: String(r.Phone ?? r.phone ?? ''),
          email: r.Email || r.email ? String(r.Email ?? r.email) : undefined,
          gstin: r.GSTIN || r.gstin ? String(r.GSTIN ?? r.gstin) : undefined,
          city: r.City || r.city ? String(r.City ?? r.city) : undefined,
        }));
        const res = await api.post(`/businesses/${activeBusinessId}/suppliers/import`, {
          rows: mapped,
        });
        const { importedCount, skippedDuplicates } = res.data.data as {
          importedCount: number;
          skippedDuplicates: unknown[];
        };
        toast(
          `Imported ${importedCount} suppliers (${skippedDuplicates.length} duplicates skipped)`,
          { variant: 'success' },
        );
        await loadSuppliers();
      } catch (err) {
        toast(getApiErrorMessage(err, 'Excel import failed'), { variant: 'error' });
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  const columns: ColumnDef<SupplierItem>[] = [
    {
      key: 'name',
      header: 'Supplier',
      render: (s) => (
        <div>
          <p className="font-semibold text-bp-text">{s.name}</p>
          <p className="text-xs text-bp-text-secondary">
            {s.contactPerson ? `${s.contactPerson} · ` : ''}
            {s.phone} {s.city ? `· ${s.city}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'gstin',
      header: 'GSTIN / Terms',
      render: (s) => (
        <div>
          <p className="font-mono text-xs text-bp-text">{s.gstin || 'Unregistered'}</p>
          <p className="text-[11px] text-bp-text-secondary">{s.paymentTermsDays} days net</p>
        </div>
      ),
    },
    {
      key: 'payable',
      header: 'Payable Balance',
      align: 'right',
      render: (s) =>
        s.outstandingPayablePaise > 0 ? (
          <Badge variant="warning">{formatINR(s.outstandingPayablePaise)}</Badge>
        ) : (
          <span className="text-xs font-semibold text-bp-success">Settled</span>
        ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (s) => (
        <div className="inline-flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<FileText className="h-3.5 w-3.5" />}
            onClick={(e) => {
              e.stopPropagation();
              void openStatement(s);
            }}
          >
            Ledger
          </Button>
          <IconButton
            size="sm"
            variant="ghost"
            aria-label={`Edit ${s.name}`}
            onClick={(e) => {
              e.stopPropagation();
              openEdit(s);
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
            Suppliers &amp; Vendors
          </h1>
          <p className="text-sm text-bp-text-secondary">
            Vendor GSTINs, payment terms, Excel import/export, payables, and supplier statements.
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
          <Button leftIcon={<Truck className="h-4 w-4" />} onClick={openCreate}>
            Add Supplier
          </Button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Switch checked={hasPayable} onChange={setHasPayable} label="With payable balance" />
        <div className="w-full sm:w-72">
          <SearchInput
            placeholder="Search supplier, phone, GSTIN..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClear={() => setSearch('')}
          />
        </div>
      </div>

      {error ? (
        <ErrorState description={error} onRetry={() => void loadSuppliers()} />
      ) : (
        <DataTable
          data={suppliers}
          columns={columns}
          loading={loading}
          keyExtractor={(s) => s.id}
          onRowClick={(s) => void openStatement(s)}
          emptyTitle="No suppliers found"
          emptyDescription="Add a vendor manually or import from Excel."
          mobileRender={(s) => (
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-bp-text">{s.name}</p>
                <p className="text-xs text-bp-text-secondary">{s.phone}</p>
              </div>
              <Badge variant={s.outstandingPayablePaise > 0 ? 'warning' : 'success'}>
                {s.outstandingPayablePaise > 0 ? formatINR(s.outstandingPayablePaise) : 'Settled'}
              </Badge>
            </div>
          )}
        />
      )}

      {/* Add / Edit Supplier Drawer */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Add Supplier'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDrawerOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="supplier-form">
              {editing ? 'Save Changes' : 'Create Supplier'}
            </Button>
          </>
        }
      >
        <form id="supplier-form" onSubmit={handleSave} className="space-y-4">
          <Input
            label="Supplier / Company Name"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input
              label="Contact Person"
              value={form.contactPerson}
              onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
            />
            <Input
              label="Phone"
              required
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input
              label="Email"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
            <Input
              label="GSTIN (Optional)"
              value={form.gstin}
              onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input
              label="Payment Terms (Days)"
              type="number"
              value={form.paymentTermsDays}
              onChange={(e) => setForm({ ...form, paymentTermsDays: e.target.value })}
            />
            {!editing && (
              <Input
                label="Opening Payable (₹)"
                type="number"
                value={form.openingBalanceRupees}
                onChange={(e) => setForm({ ...form, openingBalanceRupees: e.target.value })}
              />
            )}
          </div>
          <Input
            label="Address Line 1"
            value={form.line1}
            onChange={(e) => setForm({ ...form, line1: e.target.value })}
          />
          <div className="grid grid-cols-3 gap-2.5">
            <Input
              label="City"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
            />
            <Input
              label="State"
              value={form.state}
              onChange={(e) => setForm({ ...form, state: e.target.value })}
            />
            <Input
              label="Pincode"
              value={form.pincode}
              onChange={(e) => setForm({ ...form, pincode: e.target.value })}
            />
          </div>
          <Textarea
            label="Notes"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
        </form>
      </Drawer>

      {/* Supplier Statement & Ledger Modal */}
      <Modal
        open={statementOpen}
        onClose={() => setStatementOpen(false)}
        title={statement ? `Supplier Statement — ${statement.supplier.name}` : 'Supplier Statement'}
        size="lg"
      >
        {statementLoading || !statement ? (
          <Skeleton className="h-48 w-full" />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3 rounded-[16px] border border-bp-border bg-bp-surface-subtle/60 p-4 text-xs tabular-nums">
              <div>
                <p className="text-bp-text-secondary">Outstanding Payable</p>
                <p className="mt-0.5 font-display text-base font-bold text-bp-warning">
                  {formatINR(statement.supplier.outstandingPayablePaise)}
                </p>
              </div>
              <div>
                <p className="text-bp-text-secondary">Total Purchased</p>
                <p className="mt-0.5 font-display text-base font-bold text-bp-text">
                  {formatINR(statement.supplier.totalPurchasedPaise)}
                </p>
              </div>
              <div>
                <p className="text-bp-text-secondary">Payment Terms</p>
                <p className="mt-0.5 font-display text-base font-bold text-bp-text">
                  {statement.supplier.paymentTermsDays} days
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
                          {l.creditPaise > 0 ? `+${formatINR(l.creditPaise)}` : `-${formatINR(l.debitPaise)}`}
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
