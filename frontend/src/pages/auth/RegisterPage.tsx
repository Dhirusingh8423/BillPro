import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Building2, CheckCircle2, Eye, EyeOff, KeyRound, Lock, Mail, Phone, User } from 'lucide-react';
import { Button, Input, Select, toast } from '@/components/ui';
import { api, getApiErrorMessage } from '@/lib/api';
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
  const [showPassword, setShowPassword] = useState(false);
  const [focusField, setFocusField] = useState<'email' | 'password' | 'text' | null>(null);

  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpToken, setOtpToken] = useState<string | null>(null);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [remainingOtps, setRemainingOtps] = useState<number | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  const {
    register,
    handleSubmit,
    getValues,
    trigger,
    formState: { errors, isSubmitting },
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: { businessType: 'retail' },
  });

  const handleSendRegOtp = async () => {
    const valid = await trigger('email');
    if (!valid) return;
    setServerError(null);
    setSendingOtp(true);
    try {
      const res = await api.post('/auth/otp/send', {
        email: getValues('email'),
        purpose: 'register',
      });
      const data = res.data?.data as {
        cooldownSeconds?: number;
        remainingOtps?: number;
        devPreviewCode?: string;
      };
      setOtpSent(true);
      setOtpToken(null);
      setCooldown(data?.cooldownSeconds ?? 45);
      setRemainingOtps(typeof data?.remainingOtps === 'number' ? data.remainingOtps : null);
      if (data?.devPreviewCode) {
        toast(`Dev OTP: ${data.devPreviewCode}`, { variant: 'info' });
      } else {
        toast('Verification OTP sent to your email', { variant: 'success' });
      }
    } catch (err) {
      setServerError(getApiErrorMessage(err, 'Unable to send verification OTP'));
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyRegOtp = async () => {
    if (!/^[0-9]{6}$/.test(otpCode.trim())) {
      setServerError('Enter the 6-digit OTP code');
      return;
    }
    setServerError(null);
    setVerifyingOtp(true);
    try {
      const res = await api.post('/auth/otp/verify', {
        email: getValues('email'),
        purpose: 'register',
        code: otpCode.trim(),
      });
      setOtpToken(res.data.data.verificationToken as string);
      toast('Email verified successfully', { variant: 'success' });
    } catch (err) {
      setServerError(getApiErrorMessage(err, 'OTP verification failed'));
    } finally {
      setVerifyingOtp(false);
    }
  };

  const onSubmit = async (values: RegisterForm) => {
    setServerError(null);
    if (!otpToken) {
      setServerError('Please verify your email with the 6-digit OTP first');
      return;
    }
    try {
      await registerUser({
        name: values.name,
        email: values.email,
        phone: values.phone || undefined,
        password: values.password,
        businessName: values.businessName,
        businessType: values.businessType,
        gstin: values.gstin || undefined,
        otpVerificationToken: otpToken,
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
      activeTab="register"
      botState={{ focusField, isSubmitting, hasError: Boolean(serverError) }}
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
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="ananya@bandrastores.in"
          leftIcon={<Mail className="h-4 w-4" />}
          required
          error={errors.email?.message}
          onFocus={() => setFocusField('email')}
          {...register('email', {
            onBlur: () => setFocusField(null),
            onChange: () => {
              if (otpToken) setOtpToken(null);
            },
          })}
        />

        <div className="rounded-2xl border border-bp-border bg-bp-surface-subtle/60 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {otpToken ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-bp-success">
                <CheckCircle2 className="h-4 w-4" />
                Email verified via OTP
              </span>
            ) : (
              <Button
                type="button"
                variant="soft"
                size="sm"
                loading={sendingOtp}
                disabled={cooldown > 0 || remainingOtps === 0}
                onClick={() => void handleSendRegOtp()}
              >
                {cooldown > 0 ? `Resend in ${cooldown}s` : otpSent ? 'Resend OTP' : 'Send Email OTP'}
              </Button>
            )}
            {remainingOtps !== null && !otpToken && (
              <span className="text-[11px] font-medium text-bp-text-secondary">
                {remainingOtps} OTP{remainingOtps === 1 ? '' : 's'} left
              </span>
            )}
          </div>

          {otpSent && !otpToken && (
            <div className="flex items-end gap-2">
              <div className="flex-1 min-w-0">
                <Input
                  label="6-Digit OTP"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="123456"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  leftIcon={<KeyRound className="h-4 w-4" />}
                />
              </div>
              <Button
                type="button"
                size="md"
                loading={verifyingOtp}
                onClick={() => void handleVerifyRegOtp()}
              >
                Verify
              </Button>
            </div>
          )}
        </div>

        <Input
          label="Password"
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          placeholder="Min 8 chars, 1 uppercase, 1 number"
          leftIcon={<Lock className="h-4 w-4" />}
          rightElement={
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-bp-text-secondary hover:bg-bp-surface-subtle hover:text-bp-text focus:outline-none focus:ring-2 focus:ring-bp-primary/30 cursor-pointer"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          }
          required
          error={errors.password?.message}
          onFocus={() => setFocusField('password')}
          {...register('password', { onBlur: () => setFocusField(null) })}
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
