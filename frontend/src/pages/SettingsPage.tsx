import { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  Edit3,
  FileText,
  Layers,
  MapPin,
  Plus,
  Save,
  Upload,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  CardSubtitle,
  CardTitle,
  EmptyState,
  ErrorState,
  FilterPills,
  Input,
  Modal,
  Select,
  Skeleton,
  Switch,
  Textarea,
  toast,
} from '@/components/ui';
import { api, getApiErrorMessage } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';

interface BusinessProfileData {
  id: string;
  name: string;
  legalName: string;
  businessType: string;
  logoUrl: string | null;
  gstRegistered: boolean;
  gstin: string;
  stateCode: string;
  compositionScheme: boolean;
  phone: string;
  email: string;
  website: string;
  address: {
    line1?: string;
    line2?: string;
    city?: string;
    state?: string;
    pincode?: string;
    country?: string;
  };
  invoiceSettings: {
    prefix: string;
    nextNumber: number;
    termsAndConditions?: string;
    showLogo: boolean;
  };
  financialYearStartMonth: number;
  currencyCode: string;
  currencySymbol: string;
  modules: {
    pos: boolean;
    inventory: boolean;
    gstReports: boolean;
    restaurantPos: boolean;
    purchases: boolean;
    accounting: boolean;
    hr: boolean;
  };
}

interface BranchItem {
  id: string;
  name: string;
  code: string;
  phone: string;
  email: string;
  address: { line1?: string; city?: string; state?: string; pincode?: string };
  manager: { id: string; name: string; email: string } | null;
  settings: { invoicePrefixOverride?: string; enablePos: boolean; receiptFooter?: string };
  isHeadquarters: boolean;
  isActive: boolean;
}

interface EmployeeOption {
  userId: string;
  name: string;
  email: string;
}

type SettingsTab = 'profile' | 'tax_invoice' | 'modules' | 'branches';

export function SettingsPage() {
  const { activeBusinessId, fetchBranches } = useAuthStore();
  const [tab, setTab] = useState<SettingsTab>('profile');
  const [profile, setProfile] = useState<BusinessProfileData | null>(null);
  const [branches, setBranches] = useState<BranchItem[]>([]);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Branch modal state
  const [branchModalOpen, setBranchModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<BranchItem | null>(null);
  const [branchForm, setBranchForm] = useState({
    name: '',
    code: '',
    phone: '',
    line1: '',
    city: '',
    state: '',
    pincode: '',
    managerId: '',
    enablePos: true,
    invoicePrefixOverride: '',
    receiptFooter: '',
    isActive: true,
  });

  const loadData = useCallback(async () => {
    if (!activeBusinessId) return;
    setLoading(true);
    setError(null);
    try {
      const [profRes, branchRes] = await Promise.all([
        api.get(`/businesses/${activeBusinessId}/profile`),
        api.get(`/businesses/${activeBusinessId}/branches`),
      ]);
      setProfile(profRes.data.data.profile as BusinessProfileData);
      setBranches(branchRes.data.data.branches as BranchItem[]);

      // Employees list for manager dropdown (best effort if user has permission)
      try {
        const empRes = await api.get(`/businesses/${activeBusinessId}/employees`);
        setEmployees(empRes.data.data.employees as EmployeeOption[]);
      } catch {
        setEmployees([]);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load business settings'));
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSaveProfile = async () => {
    if (!activeBusinessId || !profile) return;
    setSaving(true);
    try {
      const res = await api.patch(`/businesses/${activeBusinessId}/profile`, {
        name: profile.name,
        legalName: profile.legalName,
        businessType: profile.businessType,
        gstRegistered: profile.gstRegistered,
        gstin: profile.gstin,
        compositionScheme: profile.compositionScheme,
        phone: profile.phone,
        email: profile.email,
        website: profile.website,
        address: profile.address,
        invoiceSettings: profile.invoiceSettings,
        financialYearStartMonth: profile.financialYearStartMonth,
        currencyCode: profile.currencyCode,
        currencySymbol: profile.currencySymbol,
        modules: profile.modules,
      });
      setProfile(res.data.data.profile as BusinessProfileData);
      toast('Business settings saved', { variant: 'success' });
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeBusinessId) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      toast('Logo must be PNG, JPEG, or WebP', { variant: 'error' });
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast('Logo file must be under 2 MB', { variant: 'error' });
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const dataUrl = String(reader.result);
        const res = await api.post(`/businesses/${activeBusinessId}/logo`, { dataUrl });
        setProfile((prev) => (prev ? { ...prev, logoUrl: res.data.data.logoUrl } : prev));
        toast('Business logo updated', { variant: 'success' });
      } catch (err) {
        toast(getApiErrorMessage(err), { variant: 'error' });
      }
    };
    reader.readAsDataURL(file);
  };

  const openCreateBranch = () => {
    setEditingBranch(null);
    setBranchForm({
      name: '',
      code: '',
      phone: '',
      line1: '',
      city: '',
      state: '',
      pincode: '',
      managerId: '',
      enablePos: true,
      invoicePrefixOverride: '',
      receiptFooter: '',
      isActive: true,
    });
    setBranchModalOpen(true);
  };

  const openEditBranch = (b: BranchItem) => {
    setEditingBranch(b);
    setBranchForm({
      name: b.name,
      code: b.code,
      phone: b.phone ?? '',
      line1: b.address.line1 ?? '',
      city: b.address.city ?? '',
      state: b.address.state ?? '',
      pincode: b.address.pincode ?? '',
      managerId: b.manager?.id ?? '',
      enablePos: b.settings.enablePos,
      invoicePrefixOverride: b.settings.invoicePrefixOverride ?? '',
      receiptFooter: b.settings.receiptFooter ?? '',
      isActive: b.isActive,
    });
    setBranchModalOpen(true);
  };

  const handleSaveBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusinessId) return;
    const payload = {
      name: branchForm.name,
      code: branchForm.code,
      phone: branchForm.phone || undefined,
      address: {
        line1: branchForm.line1 || undefined,
        city: branchForm.city || undefined,
        state: branchForm.state || undefined,
        pincode: branchForm.pincode || undefined,
      },
      managerId: branchForm.managerId || null,
      settings: {
        enablePos: branchForm.enablePos,
        invoicePrefixOverride: branchForm.invoicePrefixOverride || undefined,
        receiptFooter: branchForm.receiptFooter || undefined,
      },
      ...(editingBranch ? { isActive: branchForm.isActive } : {}),
    };

    try {
      if (editingBranch) {
        await api.patch(`/businesses/${activeBusinessId}/branches/${editingBranch.id}`, payload);
        toast('Branch updated', { variant: 'success' });
      } else {
        await api.post(`/businesses/${activeBusinessId}/branches`, payload);
        toast('Branch created', { variant: 'success' });
      }
      setBranchModalOpen(false);
      await Promise.all([loadData(), fetchBranches(activeBusinessId)]);
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-64 w-full rounded-[20px]" />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <ErrorState
        title="Unable to load settings"
        description={error ?? 'Profile unavailable'}
        onRetry={() => void loadData()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-bp-text">
            Business &amp; Branch Settings
          </h1>
          <p className="text-sm text-bp-text-secondary">
            Configure GST registration, invoice numbering, modules, and branch outlets.
          </p>
        </div>
        {tab !== 'branches' && (
          <Button
            loading={saving}
            leftIcon={<Save className="h-4 w-4" />}
            onClick={() => void handleSaveProfile()}
          >
            Save Changes
          </Button>
        )}
      </div>

      <FilterPills
        value={tab}
        onChange={(v) => setTab(v as SettingsTab)}
        options={[
          { label: 'Business Profile', value: 'profile' },
          { label: 'GST & Invoicing', value: 'tax_invoice' },
          { label: 'Modules', value: 'modules' },
          { label: 'Branches', value: 'branches', count: branches.length },
        ]}
      />

      {tab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-4 space-y-4">
            <CardHeader>
              <div>
                <CardTitle>Brand Logo</CardTitle>
                <CardSubtitle>PNG, JPEG, or WebP up to 2 MB</CardSubtitle>
              </div>
              <Building2 className="h-4 w-4 text-bp-primary" />
            </CardHeader>
            <div className="flex flex-col items-center gap-4 rounded-[16px] border border-dashed border-bp-border-strong bg-bp-surface-subtle/50 p-6">
              {profile.logoUrl ? (
                <img
                  src={profile.logoUrl}
                  alt={profile.name}
                  className="h-24 w-24 rounded-2xl object-contain bg-white p-2 border border-bp-border"
                />
              ) : (
                <div className="flex h-24 w-24 items-center justify-center rounded-2xl bg-bp-primary-light text-bp-primary font-display text-2xl font-extrabold">
                  {profile.name.slice(0, 2).toUpperCase()}
                </div>
              )}
              <label className="inline-flex items-center gap-2 rounded-[12px] bg-bp-primary-light px-4 py-2 text-xs font-semibold text-bp-primary-dark dark:text-bp-primary cursor-pointer hover:opacity-90">
                <Upload className="h-3.5 w-3.5" />
                <span>Upload Logo</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
              </label>
            </div>
          </Card>

          <Card className="lg:col-span-8 space-y-4">
            <CardHeader>
              <div>
                <CardTitle>Organization Details</CardTitle>
                <CardSubtitle>Contact &amp; registered business address</CardSubtitle>
              </div>
            </CardHeader>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Display Name"
                value={profile.name}
                onChange={(e) => setProfile({ ...profile, name: e.target.value })}
              />
              <Input
                label="Legal Entity Name"
                value={profile.legalName}
                onChange={(e) => setProfile({ ...profile, legalName: e.target.value })}
              />
              <Select
                label="Business Category"
                value={profile.businessType}
                onChange={(e) => setProfile({ ...profile, businessType: e.target.value })}
                options={[
                  { label: 'Retail Store', value: 'retail' },
                  { label: 'Grocery Shop', value: 'grocery' },
                  { label: 'Clothing Store', value: 'clothing' },
                  { label: 'Electronics', value: 'electronics' },
                  { label: 'Pharmacy', value: 'pharmacy' },
                  { label: 'Wholesale', value: 'wholesale' },
                  { label: 'Distributor', value: 'distributor' },
                  { label: 'Restaurant', value: 'restaurant' },
                  { label: 'Cafe', value: 'cafe' },
                  { label: 'Service Business', value: 'service' },
                  { label: 'Agency / Consultant', value: 'agency' },
                ]}
              />
              <Input
                label="Phone"
                value={profile.phone}
                onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
              />
              <Input
                label="Email"
                type="email"
                value={profile.email}
                onChange={(e) => setProfile({ ...profile, email: e.target.value })}
              />
              <Input
                label="Website"
                value={profile.website}
                onChange={(e) => setProfile({ ...profile, website: e.target.value })}
              />
              <Input
                label="Address Line 1"
                value={profile.address.line1 ?? ''}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    address: { ...profile.address, line1: e.target.value },
                  })
                }
              />
              <Input
                label="City"
                value={profile.address.city ?? ''}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    address: { ...profile.address, city: e.target.value },
                  })
                }
              />
              <Input
                label="State"
                value={profile.address.state ?? ''}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    address: { ...profile.address, state: e.target.value },
                  })
                }
              />
              <Input
                label="Pincode"
                value={profile.address.pincode ?? ''}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    address: { ...profile.address, pincode: e.target.value },
                  })
                }
              />
            </div>
          </Card>
        </div>
      )}

      {tab === 'tax_invoice' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Card className="space-y-4">
            <CardHeader>
              <div>
                <CardTitle>GST &amp; Financial Year</CardTitle>
                <CardSubtitle>Indian tax registration and accounting period</CardSubtitle>
              </div>
              <FileText className="h-4 w-4 text-bp-primary" />
            </CardHeader>
            <Switch
              checked={profile.gstRegistered}
              onChange={(v) => setProfile({ ...profile, gstRegistered: v })}
              label="GST Registered Business"
              description="Enable CGST / SGST / IGST tax calculation on invoices"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="GSTIN"
                placeholder="27AABCU9603R1ZM"
                value={profile.gstin}
                onChange={(e) => setProfile({ ...profile, gstin: e.target.value.toUpperCase() })}
              />
              <Select
                label="Financial Year Start"
                value={String(profile.financialYearStartMonth)}
                onChange={(e) =>
                  setProfile({ ...profile, financialYearStartMonth: Number(e.target.value) })
                }
                options={[
                  { label: 'April (Standard Indian FY)', value: '4' },
                  { label: 'January (Calendar Year)', value: '1' },
                ]}
              />
              <Input
                label="Currency Code"
                value={profile.currencyCode}
                onChange={(e) => setProfile({ ...profile, currencyCode: e.target.value })}
              />
              <Input
                label="Currency Symbol"
                value={profile.currencySymbol}
                onChange={(e) => setProfile({ ...profile, currencySymbol: e.target.value })}
              />
            </div>
            <Switch
              checked={profile.compositionScheme}
              onChange={(v) => setProfile({ ...profile, compositionScheme: v })}
              label="Composition Scheme Dealer"
            />
          </Card>

          <Card className="space-y-4">
            <CardHeader>
              <div>
                <CardTitle>Invoice Settings</CardTitle>
                <CardSubtitle>Sequential numbering and print defaults</CardSubtitle>
              </div>
            </CardHeader>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Invoice Prefix"
                value={profile.invoiceSettings.prefix}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    invoiceSettings: {
                      ...profile.invoiceSettings,
                      prefix: e.target.value.toUpperCase(),
                    },
                  })
                }
              />
              <Input
                label="Next Invoice Number"
                type="number"
                value={String(profile.invoiceSettings.nextNumber)}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    invoiceSettings: {
                      ...profile.invoiceSettings,
                      nextNumber: Number(e.target.value) || 1,
                    },
                  })
                }
              />
            </div>
            <Textarea
              label="Default Terms & Conditions"
              value={profile.invoiceSettings.termsAndConditions ?? ''}
              onChange={(e) =>
                setProfile({
                  ...profile,
                  invoiceSettings: {
                    ...profile.invoiceSettings,
                    termsAndConditions: e.target.value,
                  },
                })
              }
            />
            <Switch
              checked={profile.invoiceSettings.showLogo}
              onChange={(v) =>
                setProfile({
                  ...profile,
                  invoiceSettings: { ...profile.invoiceSettings, showLogo: v },
                })
              }
              label="Show business logo on tax invoices"
            />
          </Card>
        </div>
      )}

      {tab === 'modules' && (
        <Card className="space-y-4">
          <CardHeader>
            <div>
              <CardTitle>Business-Specific Module Configuration</CardTitle>
              <CardSubtitle>Enable only the modules relevant to your business workflow</CardSubtitle>
            </div>
            <Layers className="h-4 w-4 text-bp-primary" />
          </CardHeader>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {(
              [
                ['pos', 'POS Billing', 'Fast retail counter & barcode checkout'],
                ['inventory', 'Inventory & Warehouses', 'Stock ledgers & low-stock alerts'],
                ['gstReports', 'GST Reports', 'GSTR-1, GSTR-3B & HSN summaries'],
                ['restaurantPos', 'Restaurant POS', 'Tables, KOT & kitchen display'],
                ['purchases', 'Purchases & Vendors', 'Purchase orders & input tax credit'],
                ['accounting', 'Accounting & Ledgers', 'Cashbook, P&L & balance sheet'],
                ['hr', 'HR & Attendance', 'Staff shifts & payroll tracking'],
              ] as const
            ).map(([key, title, desc]) => (
              <div
                key={key}
                className="rounded-[16px] border border-bp-border bg-bp-surface-subtle/40 p-4"
              >
                <Switch
                  checked={profile.modules[key]}
                  onChange={(v) =>
                    setProfile({
                      ...profile,
                      modules: { ...profile.modules, [key]: v },
                    })
                  }
                  label={title}
                  description={desc}
                />
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === 'branches' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button leftIcon={<Plus className="h-4 w-4" />} onClick={openCreateBranch}>
              Add Branch
            </Button>
          </div>
          {branches.length === 0 ? (
            <EmptyState
              title="No branches configured"
              description="Create your first outlet or warehouse branch."
              actionLabel="Add Branch"
              onAction={openCreateBranch}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {branches.map((b) => (
                <Card key={b.id} className="flex flex-col justify-between gap-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-bp-primary-light text-bp-primary">
                        <MapPin className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate font-display text-sm font-bold text-bp-text">
                          {b.name}
                        </h3>
                        <p className="font-mono text-xs text-bp-text-secondary">{b.code}</p>
                      </div>
                    </div>
                    <Badge variant={b.isActive ? 'success' : 'default'}>
                      {b.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>

                  <div className="space-y-1 text-xs text-bp-text-secondary">
                    <p>{b.address.city ? `${b.address.city}${b.address.state ? `, ${b.address.state}` : ''}` : 'Address not set'}</p>
                    <p>Manager: {b.manager?.name ?? 'Unassigned'}</p>
                    <p>POS: {b.settings.enablePos ? 'Enabled' : 'Disabled'}</p>
                  </div>

                  <div className="flex items-center justify-between border-t border-bp-border pt-3">
                    {b.isHeadquarters ? <Badge variant="primary">HQ</Badge> : <span />}
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                      onClick={() => openEditBranch(b)}
                    >
                      Configure
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      <Modal
        open={branchModalOpen}
        onClose={() => setBranchModalOpen(false)}
        title={editingBranch ? `Edit ${editingBranch.name}` : 'Create New Branch'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setBranchModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="branch-form">
              {editingBranch ? 'Save Branch' : 'Create Branch'}
            </Button>
          </>
        }
      >
        <form id="branch-form" onSubmit={handleSaveBranch} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input
              label="Branch Name"
              required
              value={branchForm.name}
              onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })}
            />
            <Input
              label="Branch Code"
              required
              value={branchForm.code}
              onChange={(e) => setBranchForm({ ...branchForm, code: e.target.value.toUpperCase() })}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input
              label="Phone"
              value={branchForm.phone}
              onChange={(e) => setBranchForm({ ...branchForm, phone: e.target.value })}
            />
            <Select
              label="Branch Manager"
              value={branchForm.managerId}
              onChange={(e) => setBranchForm({ ...branchForm, managerId: e.target.value })}
              options={[
                { label: 'Unassigned', value: '' },
                ...employees.map((emp) => ({ label: `${emp.name} (${emp.email})`, value: emp.userId })),
              ]}
            />
          </div>
          <Input
            label="Address Line 1"
            value={branchForm.line1}
            onChange={(e) => setBranchForm({ ...branchForm, line1: e.target.value })}
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="City"
              value={branchForm.city}
              onChange={(e) => setBranchForm({ ...branchForm, city: e.target.value })}
            />
            <Input
              label="State"
              value={branchForm.state}
              onChange={(e) => setBranchForm({ ...branchForm, state: e.target.value })}
            />
            <Input
              label="Pincode"
              value={branchForm.pincode}
              onChange={(e) => setBranchForm({ ...branchForm, pincode: e.target.value })}
            />
          </div>
          <Input
            label="Invoice Prefix Override"
            placeholder="Optional (e.g. BLR)"
            value={branchForm.invoicePrefixOverride}
            onChange={(e) =>
              setBranchForm({ ...branchForm, invoicePrefixOverride: e.target.value.toUpperCase() })
            }
          />
          <div className="flex flex-wrap gap-5 pt-1">
            <Switch
              checked={branchForm.enablePos}
              onChange={(v) => setBranchForm({ ...branchForm, enablePos: v })}
              label="Enable POS at this branch"
            />
            {editingBranch && !editingBranch.isHeadquarters && (
              <Switch
                checked={branchForm.isActive}
                onChange={(v) => setBranchForm({ ...branchForm, isActive: v })}
                label="Branch Active"
              />
            )}
          </div>
        </form>
      </Modal>
    </div>
  );
}
