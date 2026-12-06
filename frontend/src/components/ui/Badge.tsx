import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type BadgeVariant = 'default' | 'primary' | 'success' | 'warning' | 'danger' | 'info';

const badgeVariants: Record<BadgeVariant, string> = {
  default: 'bg-bp-surface-subtle text-bp-text-secondary border-bp-border',
  primary: 'bg-bp-primary-light text-bp-primary-dark dark:text-bp-primary border-transparent',
  success: 'bg-bp-success-soft text-bp-success border-transparent',
  warning: 'bg-bp-warning-soft text-bp-warning border-transparent',
  danger: 'bg-bp-danger-soft text-bp-danger border-transparent',
  info: 'bg-bp-info-soft text-bp-info border-transparent',
};

export interface BadgeProps {
  variant?: BadgeVariant;
  dot?: boolean;
  children: ReactNode;
  className?: string;
}

export function Badge({ variant = 'default', dot = false, children, className }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap',
        badgeVariants[variant],
        className,
      )}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />}
      {children}
    </span>
  );
}
