import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowLeft, CheckCircle2, Mail } from 'lucide-react';
import { Button, Input } from '@/components/ui';
import { api, getApiErrorMessage } from '@/lib/api';
import { AuthLayout } from '@/components/auth/AuthLayout';

const forgotSchema = z.object({
  email: z.string().email('Enter a valid email address'),
});

type ForgotForm = z.infer<typeof forgotSchema>;

export function ForgotPasswordPage() {
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  const [devToken, setDevToken] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotForm>({
    resolver: zodResolver(forgotSchema),
  });

  const onSubmit = async (values: ForgotForm) => {
    setServerError(null);
    try {
      const res = await api.post('/auth/forgot-password', values);
      setSentMessage(res.data?.data?.message ?? 'Reset instructions sent.');
      if (res.data?.data?.resetTokenPreview) {
        setDevToken(res.data.data.resetTokenPreview);
      }
    } catch (err) {
      setServerError(getApiErrorMessage(err));
    }
  };

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter your account email and we will send recovery instructions."
      footer={
        <Link to="/login" className="inline-flex items-center gap-1.5 font-semibold text-bp-primary hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to sign in
        </Link>
      }
    >
      {sentMessage ? (
        <div className="space-y-4 text-center py-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-bp-success-soft text-bp-success">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <p className="text-sm font-medium text-bp-text">{sentMessage}</p>
          {devToken && (
            <div className="rounded-xl border border-bp-border bg-bp-surface-subtle p-3 text-left text-xs">
              <p className="font-semibold text-bp-text-secondary">Development Reset Token:</p>
              <p className="mt-1 break-all font-mono text-bp-primary">{devToken}</p>
              <Link
                to={`/reset-password?token=${encodeURIComponent(devToken)}`}
                className="mt-2 inline-block font-semibold text-bp-primary hover:underline"
              >
                Open Reset Password Page →
              </Link>
            </div>
          )}
        </div>
      ) : (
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
            placeholder="owner@yourbusiness.in"
            leftIcon={<Mail className="h-4 w-4" />}
            error={errors.email?.message}
            {...register('email')}
          />

          <Button type="submit" fullWidth size="lg" loading={isSubmitting}>
            Send Reset Link
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
