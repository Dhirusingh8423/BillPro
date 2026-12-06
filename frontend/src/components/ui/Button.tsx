import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/cn';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'soft';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  fullWidth?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-bp-primary text-white hover:bg-bp-primary-dark shadow-[0_6px_16px_-4px_rgba(124,58,237,0.42)] active:translate-y-[0.5px]',
  secondary:
    'bg-bp-surface-subtle text-bp-text hover:bg-bp-border border border-bp-border',
  outline:
    'bg-transparent text-bp-text border border-bp-border-strong hover:bg-bp-surface-subtle',
  ghost: 'bg-transparent text-bp-text-secondary hover:text-bp-text hover:bg-bp-surface-subtle',
  danger:
    'bg-bp-danger text-white hover:opacity-90 shadow-[0_6px_16px_-4px_rgba(220,38,38,0.35)]',
  soft: 'bg-bp-primary-light text-bp-primary-dark dark:text-bp-primary hover:opacity-90',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5 rounded-[10px]',
  md: 'h-10 px-4 text-sm gap-2 rounded-[12px]',
  lg: 'h-12 px-5 text-sm gap-2.5 rounded-[14px]',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  leftIcon,
  rightIcon,
  fullWidth = false,
  disabled,
  className,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center font-semibold transition-all duration-150 cursor-pointer',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bp-primary focus-visible:ring-offset-2 focus-visible:ring-offset-bp-bg',
        'disabled:opacity-55 disabled:cursor-not-allowed disabled:pointer-events-none',
        variantClasses[variant],
        sizeClasses[size],
        fullWidth && 'w-full',
        className,
      )}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : leftIcon}
      <span>{children}</span>
      {!loading && rightIcon}
    </button>
  );
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'soft' | 'primary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  'aria-label': string;
}

const iconVariantClasses: Record<NonNullable<IconButtonProps['variant']>, string> = {
  default:
    'bg-bp-surface border border-bp-border text-bp-text-secondary hover:text-bp-text hover:border-bp-border-strong shadow-xs',
  soft: 'bg-bp-primary-light text-bp-primary-dark dark:text-bp-primary hover:opacity-90',
  primary: 'bg-bp-primary text-white hover:bg-bp-primary-dark shadow-sm',
  ghost: 'bg-transparent text-bp-text-secondary hover:text-bp-text hover:bg-bp-surface-subtle',
  danger: 'bg-bp-danger-soft text-bp-danger hover:opacity-90',
};

const iconSizeClasses: Record<NonNullable<IconButtonProps['size']>, string> = {
  sm: 'h-8 w-8 rounded-[10px]',
  md: 'h-10 w-10 rounded-[12px]',
  lg: 'h-11 w-11 rounded-[14px]',
};

export function IconButton({
  variant = 'default',
  size = 'md',
  className,
  type = 'button',
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex shrink-0 items-center justify-center transition-all duration-150 cursor-pointer',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bp-primary focus-visible:ring-offset-2 focus-visible:ring-offset-bp-bg',
        'disabled:opacity-50 disabled:cursor-not-allowed',
        iconVariantClasses[variant],
        iconSizeClasses[size],
        className,
      )}
      {...props}
    />
  );
}
