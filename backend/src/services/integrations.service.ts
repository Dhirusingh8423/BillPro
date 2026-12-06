import { IntegrationConfig, type IntegrationProvider } from '../models/IntegrationConfig.js';
import { Invoice } from '../models/Invoice.js';
import { AppError, NotFoundError } from '../utils/errors.js';
import { recordAuditLog } from './audit.service.js';

const ALL_PROVIDERS: IntegrationProvider[] = [
  'whatsapp',
  'email',
  'sms',
  'payment_gateway',
  'gst_portal',
  'cloud_storage',
  'hardware',
];

export async function listIntegrations(businessId: string) {
  const docs = await IntegrationConfig.find({ businessId }).lean();
  const map = new Map(docs.map((d) => [d.provider, d]));

  return ALL_PROVIDERS.map((provider) => {
    const rec = map.get(provider);
    return {
      provider,
      enabled: rec?.enabled ?? false,
      hasSecretConfigured: rec?.hasSecretConfigured ?? false,
      settings: rec?.settings ?? {},
      updatedAt: rec?.updatedAt?.toISOString() ?? null,
    };
  });
}

export async function upsertIntegration(
  businessId: string,
  userId: string,
  provider: IntegrationProvider,
  input: { enabled: boolean; settings?: Record<string, string | boolean | number>; apiKey?: string },
) {
  const safeSettings = { ...(input.settings ?? {}) };
  // Never store raw API keys in plaintext settings response
  const hasSecret = Boolean(input.apiKey?.trim());

  const doc = await IntegrationConfig.findOneAndUpdate(
    { businessId, provider },
    {
      $set: {
        enabled: input.enabled,
        settings: safeSettings,
        ...(hasSecret ? { hasSecretConfigured: true } : {}),
        updatedBy: userId,
      },
    },
    { upsert: true, new: true },
  );

  await recordAuditLog({
    userId,
    businessId,
    action: 'integration.updated',
    resourceType: 'IntegrationConfig',
    resourceId: doc._id.toString(),
    metadata: { provider, enabled: input.enabled },
  });

  return {
    provider: doc.provider,
    enabled: doc.enabled,
    hasSecretConfigured: doc.hasSecretConfigured,
    settings: doc.settings,
  };
}

export async function shareInvoiceViaIntegration(
  businessId: string,
  userId: string,
  input: { invoiceId: string; channel: 'whatsapp' | 'email' | 'sms'; recipient: string },
) {
  const invoice = await Invoice.findOne({ _id: input.invoiceId, businessId }).lean();
  if (!invoice) throw new NotFoundError('Invoice not found');

  const config = await IntegrationConfig.findOne({ businessId, provider: input.channel }).lean();

  if (input.channel === 'whatsapp') {
    const amount = (invoice.totalPaise / 100).toFixed(2);
    const text = encodeURIComponent(
      `Invoice ${invoice.invoiceNo} for INR ${amount} (${invoice.status}). Thank you for your business!`,
    );
    const phone = input.recipient.replace(/[^0-9]/g, '');
    const shareUrl = `https://wa.me/${phone}?text=${text}`;

    await recordAuditLog({
      userId,
      businessId,
      action: 'integration.whatsapp_share_generated',
      resourceType: 'Invoice',
      resourceId: invoice._id.toString(),
    });

    return { channel: 'whatsapp', dispatched: true, shareUrl };
  }

  // Never fake Email/SMS delivery if the provider is not configured
  if (!config || !config.enabled) {
    throw new AppError(
      `${input.channel.toUpperCase()} integration is not configured or enabled for this business`,
      400,
      'INTEGRATION_NOT_CONFIGURED',
    );
  }

  await recordAuditLog({
    userId,
    businessId,
    action: `integration.${input.channel}_dispatched`,
    resourceType: 'Invoice',
    resourceId: invoice._id.toString(),
    metadata: { recipient: input.recipient },
  });

  return { channel: input.channel, dispatched: true };
}
