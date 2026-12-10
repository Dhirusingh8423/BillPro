import type { ReactNode } from 'react';
import { Moon, ShieldCheck, Sparkles, Sun } from 'lucide-react';
import { useThemeStore } from '@/design-system/theme';
import { BillProLogo, IconButton } from '@/components/ui';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  const { mode, toggleMode } = useThemeStore();

  return (
    <div className="min-h-dvh bg-bp-bg text-bp-text grid lg:grid-cols-12 overflow-x-clip">
      {/* Left Brand Showcase (Desktop) */}
      <div
        className="hidden lg:flex lg:col-span-5 flex-col justify-between p-10 text-white relative overflow-hidden"
        style={{
          background: 'linear-gradient(155deg, #7C3AED 0%, #5B21B6 55%, #2E1065 100%)',
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full border border-white/15 bg-white/5"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-20 -bottom-24 h-72 w-72 rounded-full border border-white/10 bg-white/[0.04]"
        />

        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm">
            <Sparkles className="h-5 w-5 text-white" />
          </div>
          <div>
            <p className="font-display text-lg font-extrabold tracking-tight">BILLPRO</p>
            <p className="text-xs text-purple-100/80">Multi-Tenant Business OS</p>
          </div>
        </div>

        <div className="relative z-10 space-y-6 max-w-md">
          <h2 className="font-display text-3xl font-extrabold leading-tight tracking-tight">
            Billing, POS &amp; GST accounting built for Indian businesses.
          </h2>
          <p className="text-sm leading-relaxed text-purple-100/85">
            Manage multiple outlets, warehouses, GST invoices, and real-time cashflow from one unified, bank-grade workspace.
          </p>

          <div className="grid grid-cols-2 gap-3 pt-2">
            <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm">
              <p className="font-display text-xl font-extrabold">100%</p>
              <p className="mt-0.5 text-xs text-purple-100/80">Integer-paise GST precision</p>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm">
              <p className="font-display text-xl font-extrabold">RBAC</p>
              <p className="mt-0.5 text-xs text-purple-100/80">Verified tenant isolation</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-2 text-xs text-purple-100/80">
          <ShieldCheck className="h-4 w-4" />
          <span>Protected with rotating HttpOnly sessions &amp; audit trails</span>
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="lg:col-span-7 min-w-0 flex flex-col justify-between p-4 sm:p-8 lg:p-12 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between gap-3">
          <div className="lg:hidden min-w-0">
            <BillProLogo />
          </div>
          <div className="hidden lg:block" />
          <IconButton
            variant="default"
            size="sm"
            aria-label={mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            onClick={toggleMode}
          >
            {mode === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </IconButton>
        </div>

        <div className="mx-auto w-full max-w-md py-5 sm:py-8">
          <div className="mb-5 sm:mb-6">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-bp-text">
              {title}
            </h1>
            <p className="mt-1.5 text-sm text-bp-text-secondary">{subtitle}</p>
          </div>

          <div className="rounded-[20px] sm:rounded-[24px] border border-bp-border bg-bp-surface p-5 sm:p-7 shadow-[var(--bp-shadow-md)]">
            {children}
          </div>

          {footer && <div className="mt-5 sm:mt-6 text-center text-sm text-bp-text-secondary">{footer}</div>}
        </div>

        <p className="text-center text-xs text-bp-text-muted">
          © {new Date().getFullYear()} BILLPRO. All rights reserved.
        </p>
      </div>
    </div>
  );
}
