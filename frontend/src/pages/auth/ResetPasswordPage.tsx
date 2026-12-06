import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { KeyRound, Lock } from 'lucide-react';
import { Button, Input, toast } from '@/components/ui';
import { api, getApiErrorMessage } from '@/lib/api';
import { AuthLayout } from '@/components/auth/AuthLayout';

const resetSchema = z
  .object({
    token: z.string().min(20, 'Valid reset token is required'),
    password: z
      .string()
      .min(8, 'Minimum 8 characters')
      .regex(/[A-Z]/, 'Include at least 1 uppercase letter')
      .regex(/[0-9]/, 'Include at least 1 number'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type ResetForm = z.infer<typeof resetSchema>;

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetForm>({
    resolver: zodResolver(resetSchema),
    defaultValues: {
      token: searchParams.get('token') ?? '',
    },
  });

  const onSubmit = async (values: ResetForm) => {
    setServerError(null);
    try {
      await api.post('/auth/reset-password', {
        token: values.token,
        password: values.password,
      });
      toast('Password updated. Please sign in.', { variant: 'success' });
      navigate('/login', { replace: true });
    } catch (err) {
      setServerError(getApiErrorMessage(err, 'Unable to reset password'));
    }
  };

  return (
    <AuthLayout
      title="Set a new password"
      subtitle="All active sessions will be signed out once your password is updated."
      footer={
        <Link to="/login" className="font-semibold text-bp-primary hover:underline">
          Return to sign in
        </Link>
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
          label="Reset Token"
          placeholder="Paste token from email"
          leftIcon={<KeyRound className="h-4 w-4" />}
          error={errors.token?.message}
          {...register('token')}
        />

        <Input
          label="New Password"
          type="password"
          placeholder="Min 8 chars, 1 uppercase, 1 number"
          leftIcon={<Lock className="h-4 w-4" />}
          error={errors.password?.message}
          {...register('password')}
        />

        <Input
          label="Confirm New Password"
          type="password"
          placeholder="Repeat password"
          leftIcon={<Lock className="h-4 w-4" />}
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />

        <Button type="submit" fullWidth size="lg" loading={isSubmitting}>
          Update Password
        </Button>
      </form>
    </AuthLayout>
  );
}
