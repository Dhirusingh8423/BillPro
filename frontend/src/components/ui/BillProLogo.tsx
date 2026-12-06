import { cn } from '@/lib/cn';

interface BillProLogoProps {
  compact?: boolean;
  className?: string;
}

export function BillProLogo({ compact = false, className }: BillProLogoProps) {
  return (
    <div className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <div
        className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#7C3AED] to-[#5B21B6] text-white shadow-[0_8px_18px_-4px_rgba(124,58,237,0.45)]"
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none">
          <path
            d="M6.5 4.75h7.25a3.75 3.75 0 0 1 0 7.5H6.5V4.75Z"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <path
            d="M6.5 12.25h8a3.75 3.75 0 0 1 0 7.5H6.5v-7.5Z"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <circle cx="17.5" cy="6.5" r="1.5" fill="#EDE9FE" />
        </svg>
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
