import { cn } from '@/lib/cn';

interface BillProLogoProps {
  compact?: boolean;
  className?: string;
}

export function BillProLogo({ compact = false, className }: BillProLogoProps) {
  return (
    <div className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <div
        className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-bp-border/60 bg-white shadow-[0_6px_16px_-4px_rgba(124,58,237,0.28)]"
        aria-hidden="true"
      >
        <img
          src="/assets/billpro-logo.png"
          alt="BILLPRO"
          className="h-full w-full object-cover"
          loading="eager"
        />
      </div>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="font-display text-base font-extrabold tracking-tight text-bp-text">
            BILL<span className="text-bp-primary">PRO</span>
          </span>
          <span className="text-[10px] font-semibold tracking-wider text-bp-text-secondary uppercase">
            Fintech Suite
          </span>
        </div>
      )}
    </div>
  );
}
