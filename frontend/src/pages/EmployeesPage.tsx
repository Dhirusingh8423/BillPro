import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Edit3,
  Plus,
  Shield,
  UserPlus,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  DataTable,
  Drawer,
  ErrorState,
  FilterPills,
  Input,
  Modal,
  Select,
  Skeleton,
  toast,
  type ColumnDef,
} from '@/components/ui';
import { api, getApiErrorMessage } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';

interface EmployeeItem {
  membershipId: string;
  userId: string;
  name: string;
  email: string;
  phone: string;
  lastLoginAt: string | null;
  status: 'active' | 'invited' | 'revoked';
  role: { id: string; name: string; slug: string };
  branchIds: string[];
}

interface RoleItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  isSystem: boolean;
  permissions: string[];
  allowedModules: string[];
}

interface PermissionItem {
  key: string;
  module: string;
  description: string;
}

interface ActivityLogItem {
  id: string;
  action: string;
  resourceType: string;
  ipAddress: string | null;
  createdAt: string;
}

const MODULE_OPTIONS = [
  { key: 'overview', label: 'Overview' },
  { key: 'pos', label: 'POS' },
  { key: 'sales', label: 'Sales' },
  { key: 'purchases', label: 'Purchases' },
  { key: 'products', label: 'Products' },
  { key: 'inventory', label: 'Inventory' },
  { key: 'customers', label: 'Customers' },
  { key: 'finance', label: 'Finance' },
  { key: 'reports', label: 'Reports' },
];

export function EmployeesPage() {
  const { activeBusinessId, branches } = useAuthStore();
  const [tab, setTab] = useState<'employees' | 'roles'>('employees');
  const [employees, setEmployees] = useState<EmployeeItem[]>([]);
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [permissionsCatalog, setPermissionsCatalog] = useState<PermissionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Invite / Create Employee modal
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    roleId: '',
    branchIds: [] as string[],
  });

  // Edit Employee drawer
  const [editingEmp, setEditingEmp] = useState<EmployeeItem | null>(null);
  const [editEmpForm, setEditEmpForm] = useState({
    name: '',
    phone: '',
    roleId: '',
    branchIds: [] as string[],
    status: 'active' as EmployeeItem['status'],
  });

  // Activity modal
  const [activityEmp, setActivityEmp] = useState<EmployeeItem | null>(null);
  const [activityLogs, setActivityLogs] = useState<ActivityLogItem[]>([]);
  const [activityLoading, setActivityLoading] = useState(false);

  // Role modal
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleItem | null>(null);
  const [roleForm, setRoleForm] = useState({
    name: '',
    description: '',
    permissions: [] as string[],
    allowedModules: ['*'] as string[],
  });

  const loadData = useCallback(async () => {
    if (!activeBusinessId) return;
    setLoading(true);
    setError(null);
    try {
      const [empRes, roleRes, permRes] = await Promise.all([
        api.get(`/businesses/${activeBusinessId}/employees`),
        api.get(`/businesses/${activeBusinessId}/roles`),
        api.get(`/businesses/${activeBusinessId}/permissions`),
      ]);
      const empList = empRes.data.data.employees as EmployeeItem[];
      const roleList = roleRes.data.data.roles as RoleItem[];
      setEmployees(empList);
      setRoles(roleList);
      setPermissionsCatalog(permRes.data.data.permissions as PermissionItem[]);
      if (roleList.length > 0 && !inviteForm.roleId) {
        setInviteForm((prev) => ({ ...prev, roleId: roleList[0].id }));
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load team & permissions'));
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId, inviteForm.roleId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusinessId) return;
    try {
      await api.post(`/businesses/${activeBusinessId}/employees`, inviteForm);
      toast('Employee account created', { variant: 'success' });
      setInviteOpen(false);
      setInviteForm({
        name: '',
        email: '',
        phone: '',
        password: '',
        roleId: roles[0]?.id ?? '',
        branchIds: [],
      });
      await loadData();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const openEditEmployee = (emp: EmployeeItem) => {
    setEditingEmp(emp);
    setEditEmpForm({
      name: emp.name,
      phone: emp.phone,
      roleId: emp.role.id,
      branchIds: emp.branchIds,
      status: emp.status,
    });
  };

  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusinessId || !editingEmp) return;
    try {
      await api.patch(
        `/businesses/${activeBusinessId}/employees/${editingEmp.membershipId}`,
        editEmpForm,
      );
      toast('Employee updated', { variant: 'success' });
      setEditingEmp(null);
      await loadData();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const openActivity = async (emp: EmployeeItem) => {
    if (!activeBusinessId) return;
    setActivityEmp(emp);
    setActivityLoading(true);
    try {
      const res = await api.get(
        `/businesses/${activeBusinessId}/employees/${emp.membershipId}/activity`,
      );
      setActivityLogs(res.data.data.activity as ActivityLogItem[]);
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
      setActivityLogs([]);
    } finally {
      setActivityLoading(false);
    }
  };

  const openRoleModal = (role?: RoleItem) => {
    if (role) {
      setEditingRole(role);
      setRoleForm({
        name: role.name,
        description: role.description,
        permissions: role.permissions,
        allowedModules: role.allowedModules,
      });
    } else {
      setEditingRole(null);
      setRoleForm({
        name: '',
        description: '',
        permissions: ['business.read', 'sales.create', 'sales.read'],
        allowedModules: ['overview', 'pos', 'sales'],
      });
    }
    setRoleModalOpen(true);
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusinessId) return;
    try {
      if (editingRole) {
        await api.patch(`/businesses/${activeBusinessId}/roles/${editingRole.id}`, roleForm);
        toast('Role updated', { variant: 'success' });
      } else {
        await api.post(`/businesses/${activeBusinessId}/roles`, roleForm);
        toast('Custom role created', { variant: 'success' });
      }
      setRoleModalOpen(false);
      await loadData();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const toggleArrayItem = (arr: string[], item: string) =>
    arr.includes(item) ? arr.filter((x) => x !== item) : [...arr, item];

  const columns: ColumnDef<EmployeeItem>[] = [
    {
      key: 'name',
      header: 'Employee',
      render: (emp) => (
        <div>
          <p className="font-semibold text-bp-text">{emp.name}</p>
          <p className="text-xs text-bp-text-secondary">{emp.email}</p>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      render: (emp) => <Badge variant="primary">{emp.role.name}</Badge>,
    },
    {
      key: 'branches',
      header: 'Branch Access',
      render: (emp) =>
        emp.branchIds.length === 0 ? (
          <span className="text-xs text-bp-text-secondary">All Branches</span>
        ) : (
          <Badge variant="default">{emp.branchIds.length} restricted</Badge>
        ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (emp) => (
        <Badge
          variant={
            emp.status === 'active' ? 'success' : emp.status === 'invited' ? 'warning' : 'danger'
          }
          dot
        >
          {emp.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (emp) => (
        <div className="inline-flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<Activity className="h-3.5 w-3.5" />}
            onClick={(e) => {
              e.stopPropagation();
              void openActivity(emp);
            }}
          >
            Activity
          </Button>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Edit3 className="h-3.5 w-3.5" />}
            onClick={(e) => {
              e.stopPropagation();
              openEditEmployee(emp);
            }}
          >
            Edit
          </Button>
        </div>
      ),
    },
  ];

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-64 w-full rounded-[20px]" />
      </div>
    );
  }

  if (error) {
    return (
      <ErrorState
        title="Unable to load employees & roles"
        description={error}
        onRetry={() => void loadData()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-bp-text">
            Employees &amp; Access Control
          </h1>
          <p className="text-sm text-bp-text-secondary">
            Manage staff accounts, custom roles, granular permissions, and branch restrictions.
          </p>
        </div>
        {tab === 'employees' ? (
          <Button leftIcon={<UserPlus className="h-4 w-4" />} onClick={() => setInviteOpen(true)}>
            Add Employee
          </Button>
        ) : (
          <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => openRoleModal()}>
            New Custom Role
          </Button>
        )}
      </div>

      <FilterPills
        value={tab}
        onChange={(v) => setTab(v as 'employees' | 'roles')}
        options={[
          { label: 'Employees', value: 'employees', count: employees.length },
          { label: 'Roles & Permissions', value: 'roles', count: roles.length },
        ]}
      />

      {tab === 'employees' ? (
        <DataTable
          data={employees}
          columns={columns}
          keyExtractor={(e) => e.membershipId}
          mobileRender={(emp) => (
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-bp-text">{emp.name}</p>
                  <p className="text-xs text-bp-text-secondary">{emp.email}</p>
                </div>
                <Badge variant={emp.status === 'active' ? 'success' : 'danger'}>{emp.status}</Badge>
              </div>
              <div className="flex items-center justify-between">
                <Badge variant="primary">{emp.role.name}</Badge>
                <div className="flex gap-1.5">
                  <Button variant="ghost" size="sm" onClick={() => void openActivity(emp)}>
                    Activity
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => openEditEmployee(emp)}>
                    Edit
                  </Button>
                </div>
              </div>
            </div>
          )}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {roles.map((r) => (
            <Card key={r.id} className="flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-bp-primary-light text-bp-primary">
                    <Shield className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="font-display text-sm font-bold text-bp-text">{r.name}</h3>
                    <p className="text-[11px] text-bp-text-secondary">
                      {r.isSystem ? 'System Role' : 'Custom Role'}
                    </p>
                  </div>
                </div>
                {r.slug !== 'owner' && (
                  <Button variant="outline" size="sm" onClick={() => openRoleModal(r)}>
                    Edit
                  </Button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {r.permissions.slice(0, 6).map((p) => (
                  <Badge key={p} variant="default">
                    {p}
                  </Badge>
                ))}
                {r.permissions.length > 6 && (
                  <Badge variant="primary">+{r.permissions.length - 6} more</Badge>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Invite / Create Employee Modal */}
      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Add Employee Account"
        description="Creates an employee login scoped to this business and selected branches."
        footer={
          <>
            <Button variant="ghost" onClick={() => setInviteOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="invite-emp-form">
              Create Account
            </Button>
          </>
        }
      >
        <form id="invite-emp-form" onSubmit={handleInviteSubmit} className="space-y-4">
          <Input
            label="Full Name"
            required
            value={inviteForm.name}
            onChange={(e) => setInviteForm({ ...inviteForm, name: e.target.value })}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input
              label="Email"
              type="email"
              required
              value={inviteForm.email}
              onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
            />
            <Input
              label="Phone"
              value={inviteForm.phone}
              onChange={(e) => setInviteForm({ ...inviteForm, phone: e.target.value })}
            />
          </div>
          <Input
            label="Temporary Password"
            type="password"
            required
            hint="Min 8 chars, 1 uppercase, 1 number"
            value={inviteForm.password}
            onChange={(e) => setInviteForm({ ...inviteForm, password: e.target.value })}
          />
          <Select
            label="Assign Role"
            value={inviteForm.roleId}
            onChange={(e) => setInviteForm({ ...inviteForm, roleId: e.target.value })}
            options={roles.map((r) => ({ label: r.name, value: r.id }))}
          />
          <div>
            <p className="text-xs font-semibold text-bp-text mb-1.5">
              Branch Restrictions (leave unchecked for all branches)
            </p>
            <div className="flex flex-wrap gap-2">
              {branches.map((b) => {
                const checked = inviteForm.branchIds.includes(b.id);
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() =>
                      setInviteForm({
                        ...inviteForm,
                        branchIds: toggleArrayItem(inviteForm.branchIds, b.id),
                      })
                    }
                    className={`rounded-full px-3 py-1 text-xs font-semibold border cursor-pointer ${
                      checked
                        ? 'bg-bp-primary text-white border-bp-primary'
                        : 'bg-bp-surface-subtle text-bp-text-secondary border-bp-border'
                    }`}
                  >
                    {b.name} ({b.code})
                  </button>
                );
              })}
            </div>
          </div>
        </form>
      </Modal>

      {/* Edit Employee Drawer */}
      <Drawer
        open={Boolean(editingEmp)}
        onClose={() => setEditingEmp(null)}
        title={editingEmp ? `Edit ${editingEmp.name}` : 'Edit Employee'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditingEmp(null)}>
              Cancel
            </Button>
            <Button type="submit" form="edit-emp-form">
              Save Changes
            </Button>
          </>
        }
      >
        <form id="edit-emp-form" onSubmit={handleSaveEmployee} className="space-y-4">
          <Input
            label="Full Name"
            value={editEmpForm.name}
            onChange={(e) => setEditEmpForm({ ...editEmpForm, name: e.target.value })}
          />
          <Input
            label="Phone"
            value={editEmpForm.phone}
            onChange={(e) => setEditEmpForm({ ...editEmpForm, phone: e.target.value })}
          />
          <Select
            label="Role"
            value={editEmpForm.roleId}
            onChange={(e) => setEditEmpForm({ ...editEmpForm, roleId: e.target.value })}
            options={roles.map((r) => ({ label: r.name, value: r.id }))}
          />
          <Select
            label="Account Status"
            value={editEmpForm.status}
            onChange={(e) =>
              setEditEmpForm({
                ...editEmpForm,
                status: e.target.value as EmployeeItem['status'],
              })
            }
            options={[
              { label: 'Active', value: 'active' },
              { label: 'Invited', value: 'invited' },
              { label: 'Deactivated (Revoked)', value: 'revoked' },
            ]}
          />
          <div>
            <p className="text-xs font-semibold text-bp-text mb-1.5">Branch Restrictions</p>
            <div className="flex flex-wrap gap-2">
              {branches.map((b) => {
                const checked = editEmpForm.branchIds.includes(b.id);
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() =>
                      setEditEmpForm({
                        ...editEmpForm,
                        branchIds: toggleArrayItem(editEmpForm.branchIds, b.id),
                      })
                    }
                    className={`rounded-full px-3 py-1 text-xs font-semibold border cursor-pointer ${
                      checked
                        ? 'bg-bp-primary text-white border-bp-primary'
                        : 'bg-bp-surface-subtle text-bp-text-secondary border-bp-border'
                    }`}
                  >
                    {b.name}
                  </button>
                );
              })}
            </div>
          </div>
        </form>
      </Drawer>

      {/* Employee Activity Modal */}
      <Modal
        open={Boolean(activityEmp)}
        onClose={() => setActivityEmp(null)}
        title={`Activity History — ${activityEmp?.name ?? ''}`}
        description="Audit log of actions performed by or affecting this employee."
      >
        {activityLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : activityLogs.length === 0 ? (
          <p className="text-xs text-bp-text-secondary py-6 text-center">
            No audit events recorded yet.
          </p>
        ) : (
          <div className="divide-y divide-bp-border max-h-80 overflow-y-auto">
            {activityLogs.map((log) => (
              <div key={log.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-mono font-semibold text-bp-primary">{log.action}</p>
                  <p className="text-bp-text-secondary">{log.resourceType}</p>
                </div>
                <span className="text-[11px] text-bp-text-muted">
                  {new Date(log.createdAt).toLocaleString('en-IN')}
                </span>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* Create / Edit Custom Role Modal */}
      <Modal
        open={roleModalOpen}
        onClose={() => setRoleModalOpen(false)}
        title={editingRole ? `Edit Role: ${editingRole.name}` : 'Create Custom Role'}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRoleModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="role-form">
              Save Role
            </Button>
          </>
        }
      >
        <form id="role-form" onSubmit={handleSaveRole} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input
              label="Role Name"
              required
              placeholder="e.g. Store Cashier"
              value={roleForm.name}
              onChange={(e) => setRoleForm({ ...roleForm, name: e.target.value })}
            />
            <Input
              label="Description"
              placeholder="Optional summary"
              value={roleForm.description}
              onChange={(e) => setRoleForm({ ...roleForm, description: e.target.value })}
            />
          </div>

          <div>
            <p className="text-xs font-semibold text-bp-text mb-2">Granular Permissions</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto rounded-xl border border-bp-border p-3">
              {permissionsCatalog.map((perm) => {
                const checked = roleForm.permissions.includes(perm.key);
                return (
                  <label key={perm.key} className="flex items-start gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setRoleForm({
                          ...roleForm,
                          permissions: toggleArrayItem(roleForm.permissions, perm.key),
                        })
                      }
                      className="mt-0.5 accent-bp-primary"
                    />
                    <span>
                      <span className="font-mono font-semibold text-bp-text">{perm.key}</span>
                      <span className="block text-[11px] text-bp-text-secondary">
                        {perm.description}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-bp-text mb-2">Allowed Modules</p>
            <div className="flex flex-wrap gap-2">
              {MODULE_OPTIONS.map((mod) => {
                const checked =
                  roleForm.allowedModules.includes('*') ||
                  roleForm.allowedModules.includes(mod.key);
                return (
                  <button
                    key={mod.key}
                    type="button"
                    onClick={() => {
                      const base = roleForm.allowedModules.includes('*')
                        ? MODULE_OPTIONS.map((m) => m.key)
                        : roleForm.allowedModules;
                      setRoleForm({
                        ...roleForm,
                        allowedModules: toggleArrayItem(base, mod.key),
                      });
                    }}
                    className={`rounded-full px-3 py-1 text-xs font-semibold border cursor-pointer ${
                      checked
                        ? 'bg-bp-primary text-white border-bp-primary'
                        : 'bg-bp-surface-subtle text-bp-text-secondary border-bp-border'
                    }`}
                  >
                    {mod.label}
                  </button>
                );
              })}
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
