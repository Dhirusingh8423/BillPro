import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Building2, Lock, Mail, Phone, User } from 'lucide-react';
import { Button, Input, Select, toast } from '@/components/ui';
import { getApiErrorMessage } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import { AuthLayout } from '@/components/auth/AuthLayout';

const registerSchema = z.object({
  name: z.string().min(2, 'Full name is required'),
  email: z.string().email('Enter a valid email address'),
  phone: z.string().min(10, 'Enter a valid 10+ digit phone').optional().or(z.literal('')),
  password: z
    .string()
    .min(8, 'Minimum 8 characters')
    .regex(/[A-Z]/, 'Include at least 1 uppercase letter')
    .regex(/[0-9]/, 'Include at least 1 number'),
  businessName: z.string().min(2, 'Business name is required'),
  businessType: z.string().min(1),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Invalid 15-char GSTIN')
    .optional()
    .or(z.literal('')),
});

type RegisterForm = z.infer<typeof registerSchema>;

export function RegisterPage() {
  const navigate = useNavigate();
  const registerUser = useAuthStore((s) => s.register);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: { businessType: 'retail' },
  });

  const onSubmit = async (values: RegisterForm) => {
    setServerError(null);
    try {
      await registerUser({
        name: values.name,
        email: values.email,
        phone: values.phone || undefined,
        password: values.password,
        businessName: values.businessName,
        businessType: values.businessType,
        gstin: values.gstin || undefined,
      });
      toast('Business workspace created', { variant: 'success' });
      navigate('/', { replace: true });
    } catch (err) {
      setServerError(getApiErrorMessage(err, 'Registration failed'));
    }
  };

  return (
    <AuthLayout
      title="Create your BillPro account"
      subtitle="Set up your owner profile and first business in under a minute."
      footer={
        <span>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-bp-primary hover:underline">
            Sign in
          </Link>
        </span>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5">
        {serverError && (
          <div
            role="alert"
            className="rounded-[12px] border border-bp-danger/30 bg-bp-danger-soft/60 px-3.5 py-2.5 text-xs font-medium text-bp-danger"
          >
            {serverError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Input
            label="Full Name"
            placeholder="Ananya Sharma"
            leftIcon={<User className="h-4 w-4" />}
            required
            error={errors.name?.message}
            {...register('name')}
          />
          <Input
            label="Phone (Optional)"
            placeholder="+91 98201 44210"
            leftIcon={<Phone className="h-4 w-4" />}
            error={errors.phone?.message}
            {...register('phone')}
          />
        </div>

        <Input
          label="Work Email"
          type="email"
          placeholder="ananya@bandrastores.in"
          leftIcon={<Mail className="h-4 w-4" />}
          required
          error={errors.email?.message}
          {...register('email')}
        />

        <Input
          label="Password"
          type="password"
          placeholder="Min 8 chars, 1 uppercase, 1 number"
          leftIcon={<Lock className="h-4 w-4" />}
          required
          error={errors.password?.message}
          {...register('password')}
        />

        <div className="border-t border-bp-border pt-3.5 space-y-3.5">
          <Input
            label="Business Name"
            placeholder="Bandra Flagship Retail Pvt Ltd"
            leftIcon={<Building2 className="h-4 w-4" />}
            required
            error={errors.businessName?.message}
            {...register('businessName')}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
            <Input
              label="GSTIN (Optional)"
              placeholder="27AABCU9603R1ZM"
              error={errors.gstin?.message}
              {...register('gstin')}
            />
          </div>
        </div>

        <Button type="submit" fullWidth size="lg" loading={isSubmitting} className="mt-2">
          Create Business &amp; Continue
        </Button>
      </form>
    </AuthLayout>
  );
}
