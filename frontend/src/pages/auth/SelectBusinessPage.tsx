import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowRight, Building2, Check, LogOut, Plus } from 'lucide-react';
import {
  Badge,
  BillProLogo,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Select,
  toast,
} from '@/components/ui';
import { cn } from '@/lib/cn';
import { getApiErrorMessage } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';

const newBusinessSchema = z.object({
  name: z.string().min(2, 'Business name is required'),
  businessType: z.string().min(1),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Invalid 15-char GSTIN')
    .optional()
    .or(z.literal('')),
  city: z.string().optional(),
});

type NewBusinessForm = z.infer<typeof newBusinessSchema>;

export function SelectBusinessPage() {
  const navigate = useNavigate();
  const { user, memberships, activeBusinessId, switchBusiness, createBusiness, logout } =
    useAuthStore();
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<NewBusinessForm>({
    resolver: zodResolver(newBusinessSchema),
    defaultValues: { businessType: 'retail' },
  });

  const handleSelect = async (businessId: string) => {
    setSwitchingId(businessId);
    try {
      await switchBusiness(businessId);
      toast('Business workspace switched', { variant: 'success' });
      navigate('/', { replace: true });
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    } finally {
      setSwitchingId(null);
    }
  };

  const onCreate = async (values: NewBusinessForm) => {
    try {
      await createBusiness({
        name: values.name,
        businessType: values.businessType,
        gstin: values.gstin || undefined,
        city: values.city || undefined,
      });
      setCreateOpen(false);
      reset();
      toast('New business created', { variant: 'success' });
      navigate('/', { replace: true });
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  return (
    <div className="min-h-screen bg-bp-bg text-bp-text flex flex-col">
      <header className="border-b border-bp-border bg-bp-surface px-4 sm:px-8 h-16 flex items-center justify-between">
        <BillProLogo />
        <div className="flex items-center gap-3">
          <span className="hidden sm:inline text-xs font-medium text-bp-text-secondary">
            {user?.email}
          </span>
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<LogOut className="h-4 w-4" />}
            onClick={() => logout()}
          >
            Sign Out
          </Button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 sm:px-6 py-8 sm:py-12 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-bp-text">
              Select a Business
            </h1>
            <p className="mt-1 text-sm text-bp-text-secondary">
              Choose an active tenant workspace or register a new business entity.
            </p>
          </div>
          <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setCreateOpen(true)}>
            New Business
          </Button>
        </div>

        {memberships.length === 0 ? (
          <EmptyState
            title="No active businesses"
            description="Create your first business to start billing and tracking GST."
            actionLabel="Create Business"
            onAction={() => setCreateOpen(true)}
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {memberships.map((m) => {
              const isActive = m.businessId === activeBusinessId;
              return (
                <Card
                  key={m.membershipId}
                  interactive
                  onClick={() => handleSelect(m.businessId)}
                  className={cn(
                    'flex flex-col justify-between gap-4',
                    isActive && 'border-bp-primary ring-1 ring-bp-primary/30',
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-bp-primary-light text-bp-primary">
                        <Building2 className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate font-display text-base font-bold text-bp-text">
                          {m.businessName}
                        </h3>
                        <p className="text-xs capitalize text-bp-text-secondary">
                          {m.businessType} · {m.roleName}
                        </p>
                      </div>
                    </div>
                    {isActive && (
                      <Badge variant="primary">
                        <Check className="h-3 w-3" /> Active
                      </Badge>
                    )}
                  </div>

                  <div className="flex items-center justify-between border-t border-bp-border pt-3 text-xs">
                    <span className="font-mono text-bp-text-secondary">
                      {m.gstin ?? 'Unregistered GST'}
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-bp-primary">
                      {switchingId === m.businessId ? 'Opening...' : 'Open'}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </main>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create New Business"
        description="Adds a new isolated tenant workspace to your account."
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="create-business-form" loading={isSubmitting}>
              Create Business
            </Button>
          </>
        }
      >
        <form id="create-business-form" onSubmit={handleSubmit(onCreate)} className="space-y-4">
          <Input
            label="Business Name"
            placeholder="e.g. Kaveri Electronics LLP"
            required
            error={errors.name?.message}
            {...register('name')}
          />
          <Select
            label="Business Type"
            options={[
              { label: 'Retail Store', value: 'retail' },
              { label: 'Grocery Shop', value: 'grocery' },
              { label: 'Clothing Store', value: 'clothing' },
              { label: 'Electronics', value: 'electronics' },
              { label: 'Pharmacy', value: 'pharmacy' },
              { label: 'Wholesale / Distributor', value: 'wholesale' },
              { label: 'Restaurant / Cafe', value: 'restaurant' },
              { label: 'Service / Agency', value: 'service' },
            ]}
            {...register('businessType')}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input
              label="GSTIN (Optional)"
              placeholder="27AABCU9603R1ZM"
              error={errors.gstin?.message}
              {...register('gstin')}
            />
            <Input label="City (Optional)" placeholder="Pune" {...register('city')} />
          </div>
        </form>
      </Modal>
    </div>
  );
}
