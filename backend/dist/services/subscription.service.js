import crypto from 'node:crypto';
import { getEnv } from '../config/env.js';
import { BillingWebhookEvent } from '../models/BillingWebhookEvent.js';
import { Branch } from '../models/Branch.js';
import { Business } from '../models/Business.js';
import { Invoice } from '../models/Invoice.js';
import { Membership } from '../models/Membership.js';
import { Product } from '../models/Product.js';
import { Subscription } from '../models/Subscription.js';
import { SubscriptionPlan } from '../models/SubscriptionPlan.js';
import { AppError, BadRequestError, NotFoundError, UnauthorizedError } from '../utils/errors.js';
import { recordAuditLog } from './audit.service.js';
const DEFAULT_PLANS = [
    {
        slug: 'free',
        name: 'Free',
        monthlyPricePaise: 0,
        annualPricePaise: 0,
        trialDays: 14,
        limits: { maxBranches: 2, maxEmployees: 5, maxProducts: 50, maxInvoicesPerMonth: 200 },
        features: {
            pos: true,
            gstReports: true,
            inventory: true,
            accounting: false,
            multiBranch: false,
            apiAccess: false,
        },
    },
    {
        slug: 'starter',
        name: 'Starter',
        monthlyPricePaise: 99900,
        annualPricePaise: 999000,
        trialDays: 14,
        limits: { maxBranches: 3, maxEmployees: 10, maxProducts: 500, maxInvoicesPerMonth: 1500 },
        features: {
            pos: true,
            gstReports: true,
            inventory: true,
            accounting: true,
            multiBranch: true,
            apiAccess: false,
        },
    },
    {
        slug: 'professional',
        name: 'Professional',
        monthlyPricePaise: 249900,
        annualPricePaise: 2499000,
        trialDays: 14,
        limits: { maxBranches: 10, maxEmployees: 50, maxProducts: 5000, maxInvoicesPerMonth: 10000 },
        features: {
            pos: true,
            gstReports: true,
            inventory: true,
            accounting: true,
            multiBranch: true,
            apiAccess: true,
        },
    },
    {
        slug: 'enterprise',
        name: 'Enterprise',
        monthlyPricePaise: 599900,
        annualPricePaise: 5999000,
        trialDays: 14,
        limits: { maxBranches: -1, maxEmployees: -1, maxProducts: -1, maxInvoicesPerMonth: -1 },
        features: {
            pos: true,
            gstReports: true,
            inventory: true,
            accounting: true,
            multiBranch: true,
            apiAccess: true,
        },
    },
];
export async function ensureSubscriptionPlansSeeded() {
    for (const plan of DEFAULT_PLANS) {
        await SubscriptionPlan.updateOne({ slug: plan.slug }, { $setOnInsert: plan }, { upsert: true });
    }
}
export async function ensureBusinessSubscription(businessId) {
    await ensureSubscriptionPlansSeeded();
    let sub = await Subscription.findOne({ businessId });
    if (!sub) {
        const now = new Date();
        const trialEnd = new Date(now.getTime() + 14 * 86400000);
        sub = await Subscription.create({
            businessId,
            planSlug: 'free',
            billingCycle: 'monthly',
            status: 'trialing',
            trialEndsAt: trialEnd,
            currentPeriodStart: now,
            currentPeriodEnd: trialEnd,
            amountPaise: 0,
            history: [
                {
                    event: 'trial_started',
                    planSlug: 'free',
                    billingCycle: 'monthly',
                    amountPaise: 0,
                    date: now,
                    note: '14-day trial initiated',
                },
            ],
        });
    }
    return sub;
}
export async function getSubscriptionContext(businessId) {
    const sub = await ensureBusinessSubscription(businessId);
    const [plans, branchesCount, employeesCount, productsCount, invoicesThisMonth] = await Promise.all([
        SubscriptionPlan.find({ isActive: true }).sort({ monthlyPricePaise: 1 }).lean(),
        Branch.countDocuments({ businessId, isActive: true }),
        Membership.countDocuments({ businessId, status: 'active' }),
        Product.countDocuments({ businessId, isActive: true }),
        Invoice.countDocuments({
            businessId,
            issuedAt: {
                $gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
            },
        }),
    ]);
    const currentPlan = plans.find((p) => p.slug === sub.planSlug) ?? plans[0];
    return {
        subscription: {
            id: sub._id.toString(),
            planSlug: sub.planSlug,
            billingCycle: sub.billingCycle,
            status: sub.status,
            trialEndsAt: sub.trialEndsAt ? sub.trialEndsAt.toISOString() : null,
            currentPeriodStart: sub.currentPeriodStart.toISOString(),
            currentPeriodEnd: sub.currentPeriodEnd.toISOString(),
            amountPaise: sub.amountPaise,
            pendingCheckout: sub.pendingCheckout ?? null,
            history: sub.history,
        },
        currentPlan,
        usage: {
            branchesCount,
            employeesCount,
            productsCount,
            invoicesThisMonth,
        },
        plans: plans.map((p) => ({
            slug: p.slug,
            name: p.name,
            monthlyPricePaise: p.monthlyPricePaise,
            annualPricePaise: p.annualPricePaise,
            trialDays: p.trialDays,
            limits: p.limits,
            features: p.features,
        })),
    };
}
export async function enforcePlanLimit(businessId, resource) {
    const ctx = await getSubscriptionContext(businessId);
    if (ctx.subscription.status === 'suspended' || ctx.subscription.status === 'cancelled') {
        throw new AppError('Subscription is suspended or inactive', 403, 'SUBSCRIPTION_INACTIVE');
    }
    const limits = ctx.currentPlan.limits;
    if (resource === 'branches' && limits.maxBranches !== -1) {
        if (ctx.usage.branchesCount >= limits.maxBranches) {
            throw new AppError(`Plan limit reached: max ${limits.maxBranches} branches on ${ctx.currentPlan.name} plan`, 403, 'PLAN_LIMIT_EXCEEDED');
        }
    }
    if (resource === 'employees' && limits.maxEmployees !== -1) {
        if (ctx.usage.employeesCount >= limits.maxEmployees) {
            throw new AppError(`Plan limit reached: max ${limits.maxEmployees} employees on ${ctx.currentPlan.name} plan`, 403, 'PLAN_LIMIT_EXCEEDED');
        }
    }
    if (resource === 'products' && limits.maxProducts !== -1) {
        if (ctx.usage.productsCount >= limits.maxProducts) {
            throw new AppError(`Plan limit reached: max ${limits.maxProducts} products on ${ctx.currentPlan.name} plan`, 403, 'PLAN_LIMIT_EXCEEDED');
        }
    }
    if (resource === 'invoices' && limits.maxInvoicesPerMonth !== -1) {
        if (ctx.usage.invoicesThisMonth >= limits.maxInvoicesPerMonth) {
            throw new AppError(`Monthly invoice limit (${limits.maxInvoicesPerMonth}) reached on ${ctx.currentPlan.name} plan`, 403, 'PLAN_LIMIT_EXCEEDED');
        }
    }
}
export async function createSubscriptionCheckoutIntent(businessId, userId, input) {
    const sub = await ensureBusinessSubscription(businessId);
    const plan = await SubscriptionPlan.findOne({ slug: input.planSlug, isActive: true }).lean();
    if (!plan)
        throw new NotFoundError('Subscription plan not found');
    // Downgrade to free does not require gateway payment
    if (plan.slug === 'free') {
        const now = new Date();
        sub.planSlug = 'free';
        sub.billingCycle = input.billingCycle;
        sub.status = 'active';
        sub.amountPaise = 0;
        sub.pendingCheckout = null;
        sub.history.unshift({
            event: 'plan_downgraded',
            planSlug: 'free',
            billingCycle: input.billingCycle,
            amountPaise: 0,
            date: now,
            note: 'Downgraded to Free plan',
        });
        await sub.save();
        await Business.updateOne({ _id: businessId }, { $set: { subscriptionPlan: 'starter' } });
        return { status: 'downgraded_to_free', intentId: null, amountPaise: 0 };
    }
    const amountPaise = input.billingCycle === 'annual' ? plan.annualPricePaise : plan.monthlyPricePaise;
    const intentId = `intent_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
    // Store pending intent WITHOUT activating subscription — activation happens ONLY via verified webhook!
    sub.pendingCheckout = {
        intentId,
        planSlug: plan.slug,
        billingCycle: input.billingCycle,
        amountPaise,
        createdAt: new Date(),
    };
    await sub.save();
    await recordAuditLog({
        userId,
        businessId,
        action: 'subscription.checkout_initiated',
        resourceType: 'Subscription',
        resourceId: sub._id.toString(),
        metadata: { intentId, planSlug: plan.slug, billingCycle: input.billingCycle, amountPaise },
    });
    return {
        status: 'awaiting_webhook_confirmation',
        intentId,
        planSlug: plan.slug,
        billingCycle: input.billingCycle,
        amountPaise,
    };
}
export function verifyWebhookSignature(rawPayload, signatureHeader) {
    if (!signatureHeader)
        return false;
    const secret = getEnv().BILLING_WEBHOOK_SECRET;
    const expectedHex = crypto.createHmac('sha256', secret).update(rawPayload).digest('hex');
    const bufA = Buffer.from(expectedHex, 'hex');
    const bufB = Buffer.from(signatureHeader.trim(), 'hex');
    if (bufA.length !== bufB.length)
        return false;
    return crypto.timingSafeEqual(bufA, bufB);
}
export async function processVerifiedBillingWebhook(params) {
    if (!verifyWebhookSignature(params.rawBody, params.signature)) {
        throw new UnauthorizedError('Invalid billing webhook signature', 'INVALID_WEBHOOK_SIGNATURE');
    }
    const { payload } = params;
    const existingEvent = await BillingWebhookEvent.findOne({ eventId: payload.eventId }).lean();
    if (existingEvent) {
        return { idempotentReplay: true, eventId: payload.eventId };
    }
    const sub = await ensureBusinessSubscription(payload.businessId);
    const now = new Date();
    if (payload.eventType === 'subscription.payment_succeeded') {
        const plan = await SubscriptionPlan.findOne({ slug: payload.planSlug }).lean();
        if (!plan)
            throw new BadRequestError('Unknown planSlug in webhook');
        const periodDays = payload.billingCycle === 'annual' ? 365 : 30;
        const periodEnd = new Date(now.getTime() + periodDays * 86400000);
        const prevSlug = sub.planSlug;
        sub.planSlug = payload.planSlug;
        sub.billingCycle = payload.billingCycle;
        sub.status = 'active';
        sub.currentPeriodStart = now;
        sub.currentPeriodEnd = periodEnd;
        sub.amountPaise = payload.amountPaise;
        sub.pendingCheckout = null;
        sub.history.unshift({
            event: prevSlug === payload.planSlug ? 'subscription_renewed' : 'plan_upgraded',
            planSlug: payload.planSlug,
            billingCycle: payload.billingCycle,
            amountPaise: payload.amountPaise,
            date: now,
            note: `Verified webhook ${payload.eventId}`,
        });
        await sub.save();
        const bizTier = payload.planSlug === 'enterprise'
            ? 'enterprise'
            : payload.planSlug === 'professional'
                ? 'growth'
                : 'starter';
        await Business.updateOne({ _id: payload.businessId }, { $set: { subscriptionPlan: bizTier } });
    }
    else {
        sub.status = 'past_due';
        sub.history.unshift({
            event: 'payment_failed',
            planSlug: sub.planSlug,
            billingCycle: sub.billingCycle,
            amountPaise: payload.amountPaise,
            date: now,
            note: `Webhook ${payload.eventId}`,
        });
        await sub.save();
    }
    await BillingWebhookEvent.create({
        eventId: payload.eventId,
        provider: params.payload.provider ?? 'razorpay',
        eventType: payload.eventType,
        businessId: payload.businessId,
        amountPaise: payload.amountPaise,
    });
    await recordAuditLog({
        businessId: payload.businessId,
        action: `billing.${payload.eventType}`,
        resourceType: 'Subscription',
        resourceId: sub._id.toString(),
        metadata: { eventId: payload.eventId, planSlug: payload.planSlug, amountPaise: payload.amountPaise },
    });
    return { idempotentReplay: false, eventId: payload.eventId, status: sub.status };
}
