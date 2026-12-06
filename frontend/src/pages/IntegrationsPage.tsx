import { useCallback, useEffect, useState } from 'react';
import {
  Cloud,
  CreditCard,
  FileCheck2,
  Mail,
  MessageSquare,
  Plug,
  Printer,
  Smartphone,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  CardSubtitle,
  CardTitle,
  ErrorState,
  Input,
  Modal,
  Skeleton,
  Switch,
  toast,
} from '@/components/ui';
import { api, getApiErrorMessage } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';

interface IntegrationItem {
  provider:
    | 'whatsapp'
    | 'email'
    | 'sms'
    | 'payment_gateway'
    | 'gst_portal'
    | 'cloud_storage'
    | 'hardware';
  enabled: boolean;
  hasSecretConfigured: boolean;
  settings: Record<string, string | boolean | number>;
}

const PROVIDER_META: Record<
  IntegrationItem['provider'],
  { title: string; description: string; icon: typeof Plug; fields: Array<{ key: string; label: string; placeholder: string }> }
> = {
  whatsapp: {
    title: 'WhatsApp Invoice Sharing',
    description: 'Share tax invoices & payment links directly via WhatsApp Business or wa.me.',
    icon: MessageSquare,
    fields: [{ key: 'businessPhone', label: 'Sender Phone', placeholder: '+91 98201 00000' }],
  },
  email: {
    title: 'Email Invoices (SMTP)',
    description: 'Send automated PDF tax invoices and payment reminders via SMTP.',
    icon: Mail,
    fields: [
      { key: 'smtpHost', label: 'SMTP Host', placeholder: 'smtp.resend.com' },
      { key: 'fromEmail', label: 'From Email', placeholder: 'billing@yourbusiness.in' },
    ],
  },
  sms: {
    title: 'SMS Notifications (DLT)',
    description: 'DLT-compliant transactional SMS receipts and due reminders.',
    icon: Smartphone,
    fields: [{ key: 'senderId', label: 'DLT Sender ID', placeholder: 'BILLPR' }],
  },
  payment_gateway: {
    title: 'Payment Gateway (UPI / Cards)',
    description: 'Razorpay / Cashfree UPI QR and payment link reconciliation.',
    icon: CreditCard,
    fields: [
      { key: 'gateway', label: 'Provider', placeholder: 'Razorpay / Cashfree' },
      { key: 'merchantId', label: 'Merchant Key ID', placeholder: 'rzp_live_...' },
    ],
  },
  gst_portal: {
    title: 'Authorized GST / E-Invoice GSP',
    description: 'Connect an authorized GSP for E-Invoice IRN & GSTR filing.',
    icon: FileCheck2,
    fields: [{ key: 'gspProvider', label: 'GSP Partner', placeholder: 'ClearTax / Masters India' }],
  },
  cloud_storage: {
    title: 'Cloud Storage & Media',
    description: 'Cloudinary / S3 storage for logos, product images, and PDF archives.',
    icon: Cloud,
    fields: [{ key: 'bucket', label: 'Bucket / Cloud Name', placeholder: 'billpro-media' }],
  },
  hardware: {
    title: 'Barcode Scanners & Thermal Printers',
    description: 'Configure USB/HID barcode scanners and 58mm/80mm thermal receipt defaults.',
    icon: Printer,
    fields: [{ key: 'printerWidth', label: 'Default Receipt Width', placeholder: '80mm or 58mm' }],
  },
};

export function IntegrationsPage() {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const [items, setItems] = useState<IntegrationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editing, setEditing] = useState<IntegrationItem | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [settingsForm, setSettingsForm] = useState<Record<string, string>>({});
  const [apiKeyInput, setApiKeyInput] = useState('');

  const loadIntegrations = useCallback(async () => {
    if (!activeBusinessId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/businesses/${activeBusinessId}/integrations`);
      setItems(res.data.data.integrations as IntegrationItem[]);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load integrations'));
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId]);

  useEffect(() => {
    void loadIntegrations();
  }, [loadIntegrations]);

  const openConfig = (item: IntegrationItem) => {
    setEditing(item);
    setEnabled(item.enabled);
    const strSettings: Record<string, string> = {};
    for (const [k, v] of Object.entries(item.settings)) {
      strSettings[k] = String(v);
    }
    setSettingsForm(strSettings);
    setApiKeyInput('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusinessId || !editing) return;
    try {
      await api.put(`/businesses/${activeBusinessId}/integrations/${editing.provider}`, {
        enabled,
        settings: settingsForm,
        ...(apiKeyInput.trim() ? { apiKey: apiKeyInput.trim() } : {}),
      });
      toast(`${PROVIDER_META[editing.provider].title} updated`, { variant: 'success' });
      setEditing(null);
      await loadIntegrations();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-bp-text">
          Integrations &amp; Hardware
        </h1>
        <p className="text-sm text-bp-text-secondary">
          Connect WhatsApp, Email, SMS, Payment Gateways, Barcode Scanners, Thermal Printers, and authorized GST GSPs.
        </p>
      </div>

      {error ? (
        <ErrorState description={error} onRetry={() => void loadIntegrations()} />
      ) : loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-44 rounded-[20px]" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((item) => {
            const meta = PROVIDER_META[item.provider];
            const Icon = meta.icon;
            return (
              <Card key={item.provider} className="flex flex-col justify-between gap-4">
                <div>
                  <CardHeader className="mb-2">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-bp-primary-light text-bp-primary">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div>
                        <CardTitle className="text-sm">{meta.title}</CardTitle>
                      </div>
                    </div>
                    <Badge variant={item.enabled ? 'success' : 'default'}>
                      {item.enabled ? 'Connected' : 'Not Configured'}
                    </Badge>
                  </CardHeader>
                  <CardSubtitle className="text-xs leading-relaxed">
                    {meta.description}
                  </CardSubtitle>
                </div>

                <div className="flex items-center justify-between border-t border-bp-border pt-3">
                  <span className="text-[11px] text-bp-text-secondary">
                    {item.hasSecretConfigured ? 'API secret stored' : 'No secret set'}
                  </span>
                  <Button variant="outline" size="sm" onClick={() => openConfig(item)}>
                    Configure
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing ? PROVIDER_META[editing.provider].title : 'Configure Integration'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button type="submit" form="int-form">
              Save Configuration
            </Button>
          </>
        }
      >
        {editing && (
          <form id="int-form" onSubmit={handleSave} className="space-y-4">
            <Switch
              checked={enabled}
              onChange={setEnabled}
              label="Enable this integration"
            />
            {PROVIDER_META[editing.provider].fields.map((f) => (
              <Input
                key={f.key}
                label={f.label}
                placeholder={f.placeholder}
                value={settingsForm[f.key] ?? ''}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, [f.key]: e.target.value })
                }
              />
            ))}
            <Input
              label="API Key / Secret (Write-only)"
              type="password"
              placeholder={editing.hasSecretConfigured ? '•••••••• (already configured)' : 'Enter secret key'}
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
            />
          </form>
        )}
      </Modal>
    </div>
  );
}
