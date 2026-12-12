import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, EyeOff, KeyRound, Lock, Mail } from 'lucide-react';
import { Button, Input, toast } from '@/components/ui';
import { api, getApiErrorMessage } from '@/lib/api';
import { useAuthStore } from '@/stores/authStore';
import { AuthLayout } from '@/components/auth/AuthLayout';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().optional(),
});

type LoginForm = z.infer<typeof loginSchema>;

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const login = useAuthStore((s) => s.login);
  const loginWithOtp = useAuthStore((s) => s.loginWithOtp);
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [focusField, setFocusField] = useState<'email' | 'password' | null>(null);
  const [hoverSubmit, setHoverSubmit] = useState(false);

  const [authMode, setAuthMode] = useState<'password' | 'otp'>('password');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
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
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  });

  const handleSendOtp = async () => {
    const validEmail = await trigger('email');
    if (!validEmail) return;
    setServerError(null);
    setSendingOtp(true);
    try {
      const res = await api.post('/auth/otp/send', {
        email: getValues('email'),
        purpose: 'login',
      });
      const data = res.data?.data as {
        cooldownSeconds?: number;
        remainingOtps?: number;
        devPreviewCode?: string;
      };
      setOtpSent(true);
      setCooldown(data?.cooldownSeconds ?? 45);
      setRemainingOtps(typeof data?.remainingOtps === 'number' ? data.remainingOtps : null);
      if (data?.devPreviewCode) {
        toast(`Dev OTP: ${data.devPreviewCode}`, { variant: 'info' });
      } else {
        toast('6-digit OTP sent to your email', { variant: 'success' });
      }
    } catch (err) {
      setServerError(getApiErrorMessage(err, 'Unable to send OTP'));
    } finally {
      setSendingOtp(false);
    }
  };

  const onSubmit = async (values: LoginForm) => {
    setServerError(null);
    try {
      if (authMode === 'otp') {
        if (!/^[0-9]{6}$/.test(otpCode.trim())) {
          setServerError('Enter the 6-digit OTP sent to your email');
          return;
        }
        await loginWithOtp(values.email, otpCode.trim());
      } else {
        if (!values.password) {
          setServerError('Password is required');
          return;
        }
        await login(values.email, values.password);
      }
      toast('Welcome back to BillPro', { variant: 'success' });
      const redirectTo = (location.state as { from?: string } | null)?.from ?? '/';
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setServerError(getApiErrorMessage(err, 'Unable to sign in'));
    }
  };

  return (
    <AuthLayout
      title="Sign in to BILLPRO"
      subtitle="Access your businesses, POS terminal, and GST reports."
      activeTab="login"
      botState={{ focusField, hoverSubmit, isSubmitting, hasError: Boolean(serverError) }}
      footer={
        <span>
          New to BillPro?{' '}
          <Link to="/register" className="font-semibold text-bp-primary hover:underline">
            Create your business account
          </Link>
        </span>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {serverError && (
          <div
            role="alert"
            className="rounded-[12px] border border-bp-danger/30 bg-bp-danger-soft/60 px-3.5 py-2.5 text-xs font-medium text-bp-danger"
          >
            {serverError}
          </div>
        )}

        <Input
          label="Work Email"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="owner@yourbusiness.in"
          leftIcon={<Mail className="h-4 w-4" />}
          error={errors.email?.message}
          onFocus={() => setFocusField('email')}
          {...register('email', { onBlur: () => setFocusField(null) })}
        />

        {authMode === 'password' ? (
          <>
            <Input
              label="Password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="••••••••"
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
              error={errors.password?.message}
              onFocus={() => setFocusField('password')}
              {...register('password', { onBlur: () => setFocusField(null) })}
            />

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setServerError(null);
                  setAuthMode('otp');
                }}
                className="text-xs font-semibold text-bp-primary hover:underline cursor-pointer"
              >
                Sign in with Email OTP
              </button>
              <Link to="/forgot-password" className="text-xs font-semibold text-bp-primary hover:underline">
                Forgot password?
              </Link>
            </div>
          </>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <Button
                type="button"
                variant="soft"
                size="sm"
                loading={sendingOtp}
                disabled={cooldown > 0 || remainingOtps === 0}
                onClick={() => void handleSendOtp()}
              >
                {cooldown > 0
                  ? `Resend in ${cooldown}s`
                  : otpSent
                    ? 'Resend OTP'
                    : 'Send 6-Digit OTP'}
              </Button>
              {remainingOtps !== null && (
                <span className="text-[11px] font-medium text-bp-text-secondary">
                  {remainingOtps} OTP{remainingOtps === 1 ? '' : 's'} left
                </span>
              )}
            </div>

            {otpSent && (
              <Input
                label="6-Digit Email OTP"
                inputMode="numeric"
                maxLength={6}
                placeholder="123456"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                leftIcon={<KeyRound className="h-4 w-4" />}
                onFocus={() => setFocusField('password')}
                onBlur={() => setFocusField(null)}
              />
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setServerError(null);
                  setAuthMode('password');
                }}
                className="text-xs font-semibold text-bp-primary hover:underline cursor-pointer"
              >
                Use password instead
              </button>
            </div>
          </div>
        )}

        <Button
          type="submit"
          fullWidth
          size="lg"
          loading={isSubmitting}
          disabled={authMode === 'otp' && !otpSent}
          onMouseEnter={() => setHoverSubmit(true)}
          onMouseLeave={() => setHoverSubmit(false)}
        >
          {authMode === 'otp' ? 'Verify OTP & Sign In' : 'Sign In'}
        </Button>
      </form>
    </AuthLayout>
  );
}
