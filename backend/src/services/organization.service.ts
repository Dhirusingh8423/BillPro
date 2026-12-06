import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { getEnv } from '../config/env.js';
import { AuditLog } from '../models/AuditLog.js';
import { Branch } from '../models/Branch.js';
import { Business } from '../models/Business.js';
import { Membership } from '../models/Membership.js';
import { Permission } from '../models/Permission.js';
import { Role, type IRole } from '../models/Role.js';
import { User, type IUser } from '../models/User.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { recordAuditLog } from './audit.service.js';
import { enforcePlanLimit } from './subscription.service.js';

export const FULL_PERMISSIONS_CATALOG = [
  { key: 'business.read', module: 'business', description: 'View business profile and dashboard' },
  { key: 'business.update', module: 'business', description: 'Edit business settings and logo' },
  { key: 'branches.read', module: 'branches', description: 'View branches' },
  { key: 'branches.manage', module: 'branches', description: 'Create and edit branches' },
  { key: 'employees.read', module: 'employees', description: 'View employees and activity' },
  { key: 'employees.manage', module: 'employees', description: 'Invite, edit, and deactivate employees' },
  { key: 'roles.manage', module: 'roles', description: 'Create and edit custom roles' },
  { key: 'sales.create', module: 'sales', description: 'Create POS bills and GST invoices' },
  { key: 'sales.read', module: 'sales', description: 'View invoices and sales' },
  { key: 'sales.cancel', module: 'sales', description: 'Void or reverse finalized sales' },
  { key: 'inventory.read', module: 'inventory', description: 'View products and stock' },
  { key: 'inventory.update', module: 'inventory', description: 'Update products and stock' },
  { key: 'reports.export', module: 'reports', description: 'Export GST and financial reports' },
  { key: 'finance.read', module: 'finance', description: 'View payments and ledgers' },
  { key: 'finance.manage', module: 'finance', description: 'Record expenses and ledger entries' },
];

export async function ensureFullPermissionsCatalog(): Promise<void> {
  for (const perm of FULL_PERMISSIONS_CATALOG) {
    await Permission.updateOne({ key: perm.key }, { $setOnInsert: perm }, { upsert: true });
  }
}

export async function getBusinessProfile(businessId: string) {
  const business = await Business.findById(businessId).lean();
  if (!business) throw new NotFoundError('Business not found');
  return {
    id: business._id.toString(),
    name: business.name,
    legalName: business.legalName ?? '',
    businessType: business.businessType,
    logoUrl: business.logoUrl ?? null,
    gstRegistered: business.gstRegistered,
    gstin: business.gstin ?? '',
    stateCode: business.stateCode ?? '',
    compositionScheme: business.compositionScheme,
    phone: business.phone ?? '',
    email: business.email ?? '',
    website: business.website ?? '',
    address: business.address ?? { country: 'India' },
    invoiceSettings: business.invoiceSettings ?? { prefix: 'BP', nextNumber: 1, showLogo: true },
    financialYearStartMonth: business.financialYearStartMonth ?? 4,
    currencyCode: business.currencyCode ?? 'INR',
    currencySymbol: business.currencySymbol ?? '₹',
    modules: business.modules,
    subscriptionPlan: business.subscriptionPlan,
  };
}

export async function updateBusinessProfile(
  businessId: string,
  userId: string,
  patch: Record<string, unknown>,
  meta?: { ipAddress?: string; userAgent?: string },
) {
  const business = await Business.findById(businessId);
  if (!business) throw new NotFoundError('Business not found');

  if (typeof patch.name === 'string') business.name = patch.name;
  if (typeof patch.legalName === 'string') business.legalName = patch.legalName;
  if (typeof patch.businessType === 'string') {
    business.businessType = patch.businessType as typeof business.businessType;
  }
  if (typeof patch.gstRegistered === 'boolean') business.gstRegistered = patch.gstRegistered;
  if (typeof patch.gstin === 'string') {
    business.gstin = patch.gstin || undefined;
    business.stateCode = patch.gstin ? patch.gstin.slice(0, 2) : undefined;
  }
  if (typeof patch.compositionScheme === 'boolean') {
    business.compositionScheme = patch.compositionScheme;
  }
  if (typeof patch.phone === 'string') business.phone = patch.phone;
  if (typeof patch.email === 'string') business.email = patch.email;
  if (typeof patch.website === 'string') business.website = patch.website;
  if (patch.address && typeof patch.address === 'object') {
    business.address = { ...business.address, ...(patch.address as Record<string, string>) };
  }
  if (patch.invoiceSettings && typeof patch.invoiceSettings === 'object') {
    business.invoiceSettings = {
      ...business.invoiceSettings,
      ...(patch.invoiceSettings as Record<string, unknown>),
    };
  }
  if (typeof patch.financialYearStartMonth === 'number') {
    business.financialYearStartMonth = patch.financialYearStartMonth;
  }
  if (typeof patch.currencyCode === 'string') business.currencyCode = patch.currencyCode;
  if (typeof patch.currencySymbol === 'string') business.currencySymbol = patch.currencySymbol;
  if (patch.modules && typeof patch.modules === 'object') {
    business.modules = { ...business.modules, ...(patch.modules as Record<string, boolean>) };
  }

  await business.save();

  await recordAuditLog({
    userId,
    businessId,
    action: 'business.updated',
    resourceType: 'Business',
    resourceId: businessId,
    metadata: { updatedFields: Object.keys(patch) },
    ipAddress: meta?.ipAddress,
    userAgent: meta?.userAgent,
  });

  return getBusinessProfile(businessId);
}

export async function updateBusinessLogo(
  businessId: string,
  userId: string,
  dataUrl: string,
  meta?: { ipAddress?: string; userAgent?: string },
) {
  const business = await Business.findByIdAndUpdate(
    businessId,
    { $set: { logoUrl: dataUrl } },
    { new: true },
  );
  if (!business) throw new NotFoundError('Business not found');

  await recordAuditLog({
    userId,
    businessId,
    action: 'business.logo_updated',
    resourceType: 'Business',
    resourceId: businessId,
    ipAddress: meta?.ipAddress,
    userAgent: meta?.userAgent,
  });

  return { logoUrl: business.logoUrl };
}

export async function listBranchesDetailed(businessId: string, allowedBranchIds: string[]) {
  const query: Record<string, unknown> = { businessId };
  if (allowedBranchIds.length > 0) {
    query._id = { $in: allowedBranchIds };
  }

  const branches = await Branch.find(query)
    .populate<{ managerId: Pick<IUser, '_id' | 'name' | 'email'> | null }>('managerId', 'name email')
    .sort({ isHeadquarters: -1, createdAt: 1 })
    .lean();

  return branches.map((b) => ({
    id: b._id.toString(),
    name: b.name,
    code: b.code,
    phone: b.phone ?? '',
    email: b.email ?? '',
    address: b.address ?? {},
    manager: b.managerId
      ? { id: b.managerId._id.toString(), name: b.managerId.name, email: b.managerId.email }
      : null,
    settings: b.settings ?? { enablePos: true },
    isHeadquarters: b.isHeadquarters,
    isActive: b.isActive,
  }));
}

export async function createBranch(
  businessId: string,
  userId: string,
  input: Record<string, unknown>,
  meta?: { ipAddress?: string; userAgent?: string },
) {
  await enforcePlanLimit(businessId, 'branches');
  const managerId = input.managerId as string | null | undefined;
  if (managerId && !mongoose.isValidObjectId(managerId)) {
    throw new BadRequestError('Invalid managerId');
  }

  const branch = await Branch.create({
    businessId,
    name: input.name,
    code: input.code,
    phone: input.phone || undefined,
    email: input.email || undefined,
    address: input.address ?? {},
    city: (input.address as { city?: string } | undefined)?.city,
    managerId: managerId || null,
    settings: input.settings ?? { enablePos: true },
    isHeadquarters: false,
  });

  await recordAuditLog({
    userId,
    businessId,
    action: 'branch.created',
    resourceType: 'Branch',
    resourceId: branch._id.toString(),
    metadata: { name: branch.name, code: branch.code },
    ipAddress: meta?.ipAddress,
    userAgent: meta?.userAgent,
  });

  return branch;
}

export async function updateBranch(
  businessId: string,
  branchId: string,
  userId: string,
  patch: Record<string, unknown>,
  meta?: { ipAddress?: string; userAgent?: string },
) {
  const branch = await Branch.findOne({ _id: branchId, businessId });
  if (!branch) throw new NotFoundError('Branch not found');

  if (typeof patch.name === 'string') branch.name = patch.name;
  if (typeof patch.code === 'string') branch.code = patch.code;
  if (typeof patch.phone === 'string') branch.phone = patch.phone;
  if (typeof patch.email === 'string') branch.email = patch.email;
  if (typeof patch.isActive === 'boolean') branch.isActive = patch.isActive;
  if (patch.managerId !== undefined) {
    branch.managerId = patch.managerId ? new mongoose.Types.ObjectId(String(patch.managerId)) : null;
  }
  if (patch.address && typeof patch.address === 'object') {
    branch.address = { ...branch.address, ...(patch.address as Record<string, string>) };
    branch.city = branch.address.city;
  }
  if (patch.settings && typeof patch.settings === 'object') {
    branch.settings = { ...branch.settings, ...(patch.settings as Record<string, unknown>) };
  }

  await branch.save();

  await recordAuditLog({
    userId,
    businessId,
    action: 'branch.updated',
    resourceType: 'Branch',
    resourceId: branchId,
    metadata: { updatedFields: Object.keys(patch) },
    ipAddress: meta?.ipAddress,
    userAgent: meta?.userAgent,
  });

  return branch;
}

export async function listRoles(businessId: string) {
  await ensureFullPermissionsCatalog();
  const roles = await Role.find({ businessId }).sort({ isSystem: -1, name: 1 }).lean();
  return roles.map((r) => ({
    id: r._id.toString(),
    name: r.name,
    slug: r.slug,
    description: r.description ?? '',
    isSystem: r.isSystem,
    permissions: r.permissions,
    allowedModules: r.allowedModules ?? ['*'],
  }));
}

export async function createRole(
  businessId: string,
  userId: string,
  input: { name: string; description?: string; permissions: string[]; allowedModules: string[] },
  meta?: { ipAddress?: string; userAgent?: string },
) {
  const slug = input.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

  const existing = await Role.findOne({ businessId, slug }).lean();
  if (existing) throw new ConflictError('A role with this name already exists');

  const role = await Role.create({
    businessId,
    name: input.name,
    slug,
    description: input.description,
    isSystem: false,
    permissions: input.permissions,
    allowedModules: input.allowedModules,
  });

  await recordAuditLog({
    userId,
    businessId,
    action: 'role.created',
    resourceType: 'Role',
    resourceId: role._id.toString(),
    metadata: { name: role.name, permissions: role.permissions },
    ipAddress: meta?.ipAddress,
    userAgent: meta?.userAgent,
  });

  return role;
}

export async function updateRole(
  businessId: string,
  roleId: string,
  userId: string,
  patch: { name?: string; description?: string; permissions?: string[]; allowedModules?: string[] },
  meta?: { ipAddress?: string; userAgent?: string },
) {
  const role = await Role.findOne({ _id: roleId, businessId });
  if (!role) throw new NotFoundError('Role not found');
  if (role.slug === 'owner') {
    throw new ForbiddenError('Owner system role permissions cannot be restricted');
  }

  if (patch.name) role.name = patch.name;
  if (patch.description !== undefined) role.description = patch.description;
  if (patch.permissions) role.permissions = patch.permissions;
  if (patch.allowedModules) role.allowedModules = patch.allowedModules;

  await role.save();

  await recordAuditLog({
    userId,
    businessId,
    action: 'role.updated',
    resourceType: 'Role',
    resourceId: roleId,
    ipAddress: meta?.ipAddress,
    userAgent: meta?.userAgent,
  });

  return role;
}

export async function listEmployees(businessId: string) {
  const memberships = await Membership.find({ businessId })
    .populate<{ userId: Pick<IUser, '_id' | 'name' | 'email' | 'phone' | 'lastLoginAt'> }>('userId', 'name email phone lastLoginAt')
    .populate<{ roleId: IRole }>('roleId')
    .sort({ createdAt: 1 })
    .lean();

  return memberships
    .filter((m) => m.userId && m.roleId)
    .map((m) => ({
      membershipId: m._id.toString(),
      userId: m.userId._id.toString(),
      name: m.userId.name,
      email: m.userId.email,
      phone: m.userId.phone ?? '',
      lastLoginAt: m.userId.lastLoginAt ?? null,
      status: m.status,
      role: {
        id: m.roleId._id.toString(),
        name: m.roleId.name,
        slug: m.roleId.slug,
      },
      branchIds: m.branchIds.map((id) => id.toString()),
    }));
}

export async function inviteOrCreateEmployee(
  businessId: string,
  actorUserId: string,
  input: {
    name: string;
    email: string;
    phone?: string;
    password: string;
    roleId: string;
    branchIds: string[];
  },
  meta?: { ipAddress?: string; userAgent?: string },
) {
  await enforcePlanLimit(businessId, 'employees');
  const role = await Role.findOne({ _id: input.roleId, businessId });
  if (!role) throw new BadRequestError('Invalid role for this business');

  let user = await User.findOne({ email: input.email.toLowerCase() });
  if (!user) {
    const passwordHash = await bcrypt.hash(input.password, getEnv().BCRYPT_ROUNDS);
    user = await User.create({
      name: input.name,
      email: input.email.toLowerCase(),
      phone: input.phone,
      passwordHash,
    });
  }

  const existingMembership = await Membership.findOne({
    userId: user._id,
    businessId,
  }).lean();
  if (existingMembership) {
    throw new ConflictError('User is already a member of this business');
  }

  const validBranches =
    input.branchIds.length > 0
      ? await Branch.find({ _id: { $in: input.branchIds }, businessId }).select('_id').lean()
      : [];

  const membership = await Membership.create({
    userId: user._id,
    businessId,
    roleId: role._id,
    branchIds: validBranches.map((b) => b._id),
    status: 'active',
    isDefault: false,
  });

  await recordAuditLog({
    userId: actorUserId,
    businessId,
    action: 'employee.created',
    resourceType: 'Membership',
    resourceId: membership._id.toString(),
    metadata: { employeeEmail: user.email, role: role.name, branchIds: input.branchIds },
    ipAddress: meta?.ipAddress,
    userAgent: meta?.userAgent,
  });

  return { membershipId: membership._id.toString(), userId: user._id.toString() };
}

export async function updateEmployee(
  businessId: string,
  membershipId: string,
  actorUserId: string,
  patch: {
    name?: string;
    phone?: string;
    roleId?: string;
    branchIds?: string[];
    status?: 'active' | 'invited' | 'revoked';
  },
  meta?: { ipAddress?: string; userAgent?: string },
) {
  const membership = await Membership.findOne({ _id: membershipId, businessId }).populate<{
    roleId: IRole;
  }>('roleId');
  if (!membership) throw new NotFoundError('Employee membership not found');

  if (membership.roleId.slug === 'owner' && patch.status === 'revoked') {
    throw new ForbiddenError('Cannot deactivate the business owner');
  }

  if (patch.name || patch.phone !== undefined) {
    await User.updateOne(
      { _id: membership.userId },
      {
        $set: {
          ...(patch.name ? { name: patch.name } : {}),
          ...(patch.phone !== undefined ? { phone: patch.phone } : {}),
        },
      },
    );
  }

  if (patch.roleId) {
    const nextRole = await Role.findOne({ _id: patch.roleId, businessId });
    if (!nextRole) throw new BadRequestError('Invalid role');
    membership.roleId = nextRole._id as unknown as IRole;
  }

  if (patch.branchIds !== undefined) {
    const validBranches =
      patch.branchIds.length > 0
        ? await Branch.find({ _id: { $in: patch.branchIds }, businessId }).select('_id').lean()
        : [];
    membership.branchIds = validBranches.map((b) => b._id);
  }

  if (patch.status) {
    membership.status = patch.status;
  }

  await membership.save();

  await recordAuditLog({
    userId: actorUserId,
    businessId,
    action: 'employee.updated',
    resourceType: 'Membership',
    resourceId: membershipId,
    metadata: { status: membership.status, updatedFields: Object.keys(patch) },
    ipAddress: meta?.ipAddress,
    userAgent: meta?.userAgent,
  });

  return { membershipId: membership._id.toString(), status: membership.status };
}

export async function getEmployeeActivity(businessId: string, membershipId: string) {
  const membership = await Membership.findOne({ _id: membershipId, businessId }).lean();
  if (!membership) throw new NotFoundError('Employee membership not found');

  const logs = await AuditLog.find({
    businessId,
    $or: [{ userId: membership.userId }, { resourceId: membershipId }],
  })
    .sort({ createdAt: -1 })
    .limit(25)
    .lean();

  return logs.map((l) => ({
    id: l._id.toString(),
    action: l.action,
    resourceType: l.resourceType,
    metadata: l.metadata ?? {},
    ipAddress: l.ipAddress ?? null,
    createdAt: l.createdAt.toISOString(),
  }));
}
