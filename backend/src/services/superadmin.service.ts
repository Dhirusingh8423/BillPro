import { AuditLog } from '../models/AuditLog.js';
import { Business } from '../models/Business.js';
import { PlatformSetting } from '../models/PlatformSetting.js';
import { Subscription } from '../models/Subscription.js';
import { SubscriptionPlan, type PlanSlug } from '../models/SubscriptionPlan.js';
import { NotFoundError } from '../utils/errors.js';
import { recordAuditLog } from './audit.service.js';
import { ensureSubscriptionPlansSeeded } from './subscription.service.js';

export async function getGlobalAdminOverview() {
  await ensureSubscriptionPlansSeeded();
  const [totalBusinesses, activeBusinesses, subscriptions, plans] = await Promise.all([
    Business.countDocuments({}),
    Business.countDocuments({ isActive: true }),
    Subscription.find({}).lean(),
    SubscriptionPlan.find({}).sort({ monthlyPricePaise: 1 }).lean(),
  ]);

  let activeSubscriptions = 0;
  let trialBusinesses = 0;
  let mrrPaise = 0;
  const planCounts: Record<string, number> = {};

  for (const s of subscriptions) {
    planCounts[s.planSlug] = (planCounts[s.planSlug] ?? 0) + 1;
    if (s.status === 'active') activeSubscriptions += 1;
    if (s.status === 'trialing') trialBusinesses += 1;
    if (s.status === 'active') {
      mrrPaise +=
        s.billingCycle === 'annual' ? Math.round(s.amountPaise / 12) : s.amountPaise;
    }
  }

  return {
    kpis: {
      totalBusinesses,
      activeBusinesses,
      activeSubscriptions,
      trialBusinesses,
      mrrPaise,
      arrPaise: mrrPaise * 12,
    },
    planBreakdown: plans.map((p) => ({
      slug: p.slug,
      name: p.name,
      count: planCounts[p.slug] ?? 0,
      monthlyPricePaise: p.monthlyPricePaise,
    })),
    plans,
  };
}

export async function listAllBusinessesAdmin() {
  const [businesses, subs] = await Promise.all([
    Business.find({})
      .populate<{ ownerId: { name: string; email: string } }>('ownerId', 'name email')
      .sort({ createdAt: -1 })
      .lean(),
    Subscription.find({}).lean(),
  ]);

  const subMap = new Map(subs.map((s) => [s.businessId.toString(), s]));

  return businesses.map((b) => {
    const sub = subMap.get(b._id.toString());
    return {
      id: b._id.toString(),
      name: b.name,
      businessType: b.businessType,
      gstin: b.gstin ?? null,
      ownerName: b.ownerId?.name ?? 'Unknown',
      ownerEmail: b.ownerId?.email ?? '',
      isActive: b.isActive,
      planSlug: sub?.planSlug ?? 'free',
      subscriptionStatus: sub?.status ?? 'trialing',
      createdAt: b.createdAt.toISOString(),
    };
  });
}

export async function setBusinessSuspensionStatus(
  businessId: string,
  adminUserId: string,
  isActive: boolean,
  reason?: string,
) {
  const business = await Business.findByIdAndUpdate(
    businessId,
    { $set: { isActive } },
    { new: true },
  );
  if (!business) throw new NotFoundError('Business not found');

  await Subscription.updateOne(
    { businessId },
    { $set: { status: isActive ? 'active' : 'suspended' } },
  );

  await recordAuditLog({
    userId: adminUserId,
    businessId,
    action: isActive ? 'admin.business_reactivated' : 'admin.business_suspended',
    resourceType: 'Business',
    resourceId: businessId,
    metadata: { reason },
  });

  return { id: business._id.toString(), isActive: business.isActive };
}

export async function updatePlanAdmin(
  slug: PlanSlug,
  patch: {
    monthlyPricePaise?: number;
    annualPricePaise?: number;
    limits?: {
      maxBranches: number;
      maxEmployees: number;
      maxProducts: number;
      maxInvoicesPerMonth: number;
    };
  },
) {
  await ensureSubscriptionPlansSeeded();
  const plan = await SubscriptionPlan.findOneAndUpdate(
    { slug },
    { $set: patch },
    { new: true },
  );
  if (!plan) throw new NotFoundError('Plan not found');
  return plan;
}

export async function getPlatformSettings() {
  const existing = await PlatformSetting.findOne({ key: 'global' }).lean();
  if (existing) return existing;
  const created = await PlatformSetting.create({ key: 'global' });
  return created.toObject();
}

export async function updatePlatformSettings(
  adminUserId: string,
  patch: {
    maintenanceMode?: boolean;
    allowNewRegistrations?: boolean;
    defaultTrialDays?: number;
    supportEmail?: string;
  },
) {
  const doc = await PlatformSetting.findOneAndUpdate(
    { key: 'global' },
    { $set: patch },
    { upsert: true, new: true },
  );
  await recordAuditLog({
    userId: adminUserId,
    action: 'admin.platform_settings_updated',
    resourceType: 'PlatformSetting',
    resourceId: doc._id.toString(),
    metadata: patch,
  });
  return doc;
}

export async function listSystemAuditLogs() {
  const logs = await AuditLog.find({})
    .populate<{ userId: { name: string; email: string } | null }>('userId', 'name email')
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();

  return logs.map((l) => ({
    id: l._id.toString(),
    action: l.action,
    resourceType: l.resourceType,
    userEmail: l.userId?.email ?? 'system/webhook',
    businessId: l.businessId?.toString() ?? null,
    ipAddress: l.ipAddress ?? null,
    createdAt: l.createdAt.toISOString(),
  }));
}
