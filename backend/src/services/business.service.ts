import type { Types } from 'mongoose';
import { Branch } from '../models/Branch.js';
import { Business, type BusinessCategory } from '../models/Business.js';
import { Warehouse } from '../models/Warehouse.js';
import { Membership } from '../models/Membership.js';
import { Permission } from '../models/Permission.js';
import { Role, type IRole } from '../models/Role.js';
import { ForbiddenError } from '../utils/errors.js';
import { recordAuditLog } from './audit.service.js';

const BASE_PERMISSIONS = [
  { key: 'business.read', module: 'business', description: 'View business profile and context' },
  { key: 'business.update', module: 'business', description: 'Update business settings' },
  { key: 'sales.create', module: 'sales', description: 'Create POS bills and invoices' },
  { key: 'sales.read', module: 'sales', description: 'View invoices and sales' },
  { key: 'sales.cancel', module: 'sales', description: 'Void or reverse finalized sales' },
  { key: 'inventory.read', module: 'inventory', description: 'View products and stock' },
  { key: 'inventory.update', module: 'inventory', description: 'Update products and stock' },
  { key: 'reports.export', module: 'reports', description: 'Export GST and financial reports' },
];

export async function ensureBasePermissionsSeeded(): Promise<void> {
  for (const perm of BASE_PERMISSIONS) {
    await Permission.updateOne({ key: perm.key }, { $setOnInsert: perm }, { upsert: true });
  }
}

export interface CreateBusinessInput {
  ownerId: string;
  name: string;
  businessType: BusinessCategory;
  gstin?: string;
  city?: string;
  phone?: string;
  isDefault?: boolean;
  ipAddress?: string;
  userAgent?: string;
}

export async function createBusinessForUser(input: CreateBusinessInput) {
  await ensureBasePermissionsSeeded();

  const business = await Business.create({
    name: input.name,
    businessType: input.businessType,
    gstin: input.gstin || undefined,
    stateCode: input.gstin ? input.gstin.slice(0, 2) : undefined,
    city: input.city || undefined,
    phone: input.phone || undefined,
    ownerId: input.ownerId,
  });

  const ownerRole = await Role.create({
    businessId: business._id,
    name: 'Owner',
    slug: 'owner',
    isSystem: true,
    permissions: ['*', ...BASE_PERMISSIONS.map((p) => p.key)],
  });

  const hqBranch = await Branch.create({
    businessId: business._id,
    name: 'Main Branch',
    code: 'HQ',
    city: input.city || undefined,
    isHeadquarters: true,
  });

  await Warehouse.create({
    businessId: business._id,
    branchId: hqBranch._id,
    name: 'Main Warehouse',
    code: 'WH-HQ',
    city: input.city || undefined,
    isDefault: true,
  });

  const existingCount = await Membership.countDocuments({ userId: input.ownerId, status: 'active' });

  const membership = await Membership.create({
    userId: input.ownerId,
    businessId: business._id,
    roleId: ownerRole._id,
    branchIds: [],
    status: 'active',
    isDefault: input.isDefault ?? existingCount === 0,
  });

  await recordAuditLog({
    userId: input.ownerId,
    businessId: business._id.toString(),
    action: 'business.created',
    resourceType: 'Business',
    resourceId: business._id.toString(),
    metadata: { name: business.name, businessType: business.businessType },
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
  });

  return {
    business: {
      id: business._id.toString(),
      name: business.name,
      businessType: business.businessType,
      gstin: business.gstin ?? null,
      subscriptionPlan: business.subscriptionPlan,
    },
    membershipId: membership._id.toString(),
    role: {
      id: ownerRole._id.toString(),
      name: ownerRole.name,
      slug: ownerRole.slug,
      permissions: ownerRole.permissions,
    },
  };
}

export interface UserMembershipSummary {
  membershipId: string;
  businessId: string;
  businessName: string;
  businessType: BusinessCategory;
  gstin: string | null;
  subscriptionPlan: string;
  roleName: string;
  roleSlug: string;
  permissions: string[];
  isDefault: boolean;
}

export async function listUserBusinesses(userId: string): Promise<UserMembershipSummary[]> {
  const memberships = await Membership.find({ userId, status: 'active' })
    .populate<{
      businessId: {
        _id: Types.ObjectId;
        name: string;
        businessType: BusinessCategory;
        gstin?: string;
        subscriptionPlan: string;
        isActive: boolean;
      };
    }>('businessId')
    .populate<{ roleId: IRole }>('roleId')
    .sort({ isDefault: -1, createdAt: 1 })
    .lean();

  return memberships
    .filter((m) => m.businessId && m.businessId.isActive && m.roleId)
    .map((m) => ({
      membershipId: m._id.toString(),
      businessId: m.businessId._id.toString(),
      businessName: m.businessId.name,
      businessType: m.businessId.businessType,
      gstin: m.businessId.gstin ?? null,
      subscriptionPlan: m.businessId.subscriptionPlan,
      roleName: m.roleId.name,
      roleSlug: m.roleId.slug,
      permissions: m.roleId.permissions,
      isDefault: m.isDefault,
    }));
}

export async function switchActiveBusiness(
  userId: string,
  businessId: string,
  meta?: { ipAddress?: string; userAgent?: string },
): Promise<UserMembershipSummary> {
  const list = await listUserBusinesses(userId);
  const target = list.find((m) => m.businessId === businessId);
  if (!target) {
    throw new ForbiddenError('You do not have active membership in this business', 'TENANT_ACCESS_DENIED');
  }

  await Membership.updateMany({ userId, status: 'active' }, { $set: { isDefault: false } });
  await Membership.updateOne({ _id: target.membershipId }, { $set: { isDefault: true } });

  await recordAuditLog({
    userId,
    businessId,
    action: 'business.switched',
    resourceType: 'Business',
    resourceId: businessId,
    ipAddress: meta?.ipAddress,
    userAgent: meta?.userAgent,
  });

  return { ...target, isDefault: true };
}
