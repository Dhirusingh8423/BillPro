import type { HTMLAttributes, ReactNode } from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  padding?: 'none' | 'sm' | 'md' | 'lg';
  interactive?: boolean;
}

const paddingMap = {
  none: 'p-0',
  sm: 'p-4',
  md: 'p-5',
  lg: 'p-6',
};

export function Card({ padding = 'md', interactive = false, className, children, ...props }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-[20px] border border-bp-border bg-bp-surface shadow-[var(--bp-shadow-sm)] transition-all duration-150',
        interactive && 'hover:border-bp-border-strong hover:shadow-[var(--bp-shadow-md)] cursor-pointer',
        paddingMap[padding],
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ className, children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('flex items-start justify-between gap-3 mb-4', className)} {...props}>
      {children}
    </div>
  );
}

export function CardTitle({ className, children, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3 className={cn('font-display text-base font-bold tracking-tight text-bp-text', className)} {...props}>
      {children}
    </h3>
  );
}

export function CardSubtitle({ className, children, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={cn('text-xs text-bp-text-secondary mt-0.5', className)} {...props}>
      {children}
    </p>
  );
}

export interface StatCardProps {
  title: string;
  value: string;
  delta?: string;
  deltaType?: 'positive' | 'negative' | 'neutral';
  icon?: ReactNode;
  subtitle?: string;
  className?: string;
}

export function StatCard({
  title,
  value,
  delta,
  deltaType = 'positive',
  icon,
  subtitle,
  className,
}: StatCardProps) {
  return (
    <Card className={cn('flex flex-col justify-between gap-3', className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-bp-text-secondary">{title}</span>
        {icon && (
          <div className="flex h-9 w-9 items-center justify-center rounded-[12px] bg-bp-primary-light text-bp-primary">
            {icon}
          </div>
        )}
      </div>
      <div className="flex items-baseline justify-between gap-2 flex-wrap">
        <span className="font-display text-2xl font-bold tracking-tight text-bp-text tabular-nums">
          {value}
        </span>
        {delta && (
          <span
            className={cn(
              'inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums',
              deltaType === 'positive' && 'bg-bp-success-soft text-bp-success',
              deltaType === 'negative' && 'bg-bp-danger-soft text-bp-danger',
              deltaType === 'neutral' && 'bg-bp-surface-subtle text-bp-text-secondary',
            )}
          >
            {deltaType === 'positive' && <ArrowUpRight className="h-3 w-3" />}
            {deltaType === 'negative' && <ArrowDownRight className="h-3 w-3" />}
            {delta}
          </span>
        )}
      </div>
      {subtitle && <p className="text-xs text-bp-text-secondary">{subtitle}</p>}
    </Card>
  );
}

export interface FintechHeroCardProps {
  label: string;
  amount: string;
  sublabel: string;
  badgeText?: string;
  actions?: Array<{
    label: string;
    icon: ReactNode;
    onClick: () => void;
  }>;
  footerItems?: Array<{
    label: string;
    value: string;
  }>;
}

export function FintechHeroCard({
  label,
  amount,
  sublabel,
  badgeText,
  actions,
  footerItems,
}: FintechHeroCardProps) {
  return (
    <div
      className="relative overflow-hidden rounded-[24px] p-6 text-white shadow-[var(--bp-shadow-hero)]"
      style={{
        background: 'linear-gradient(135deg, #7C3AED 0%, #5B21B6 58%, #3B1282 100%)',
      }}
    >
      {/* Subtle fintech geometric arcs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-14 -top-14 h-48 w-48 rounded-full border border-white/15 bg-white/5"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-20 right-10 h-44 w-44 rounded-full border border-white/10 bg-white/[0.04]"
      />

      <div className="relative z-10 flex flex-col gap-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-purple-100/85">{label}</p>
            <p className="mt-1.5 font-display text-3xl sm:text-[2.15rem] font-extrabold tracking-tight tabular-nums">
              {amount}
            </p>
            <p className="mt-1 text-xs text-purple-100/80">{sublabel}</p>
          </div>
          {badgeText && (
            <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white backdrop-blur-sm">
              {badgeText}
            </span>
          )}
        </div>

        {actions && actions.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {actions.map((action) => (
              <button
                key={action.label}
                type="button"
                onClick={action.onClick}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/16 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/25 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
              >
                {action.icon}
                <span>{action.label}</span>
              </button>
            ))}
          </div>
        )}

        {footerItems && footerItems.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 border-t border-white/15 pt-4">
            {footerItems.map((item) => (
              <div key={item.label}>
                <p className="text-[11px] font-medium text-purple-100/75">{item.label}</p>
                <p className="mt-0.5 font-display text-sm font-bold tabular-nums text-white">
                  {item.value}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
