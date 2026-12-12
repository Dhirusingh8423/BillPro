import type { ReactNode } from 'react';
import { Moon, ShieldCheck, Sun } from 'lucide-react';
import { useThemeStore } from '@/design-system/theme';
import { BillProLogo, IconButton } from '@/components/ui';
import { AnimatedReceiptBot, type ReceiptBotState } from './AnimatedReceiptBot';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
  activeTab?: 'login' | 'register';
  botState?: ReceiptBotState;
}

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
  activeTab,
  botState,
}: AuthLayoutProps) {
  const { mode, toggleMode } = useThemeStore();

  return (
    <div className="min-h-dvh bg-bp-bg bp-ambient-canvas text-bp-text grid lg:grid-cols-12 overflow-x-clip">
      {/* Left Brand Showcase (Desktop) */}
      <div
        className="hidden lg:flex lg:col-span-6 flex-col justify-between p-10 xl:p-12 text-white relative overflow-hidden border-r border-white/10"
        style={{
          background: 'linear-gradient(155deg, #070B14 0%, #0F172A 48%, #172554 100%)',
        }}
      >
        <div
          aria-hidden="true"
          className="bp-orb-drift pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-blue-500/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="bp-orb-drift-reverse pointer-events-none absolute -left-20 -bottom-24 h-72 w-72 rounded-full bg-cyan-400/15 blur-3xl"
        />

        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/25 bg-white shadow-md">
            <img
              src="/assets/billpro-logo.png"
              alt="BILLPRO"
              className="h-full w-full object-cover"
              loading="eager"
            />
          </div>
          <div>
            <p className="font-display text-lg font-extrabold tracking-tight">BILLPRO</p>
            <p className="text-xs text-purple-100/80">Multi-Tenant Business OS</p>
          </div>
        </div>

        <div className="relative z-10 space-y-5 max-w-lg w-full mx-auto">
          <AnimatedReceiptBot
            variant="hero"
            scene={activeTab ?? 'login'}
            focusField={botState?.focusField}
            hoverSubmit={botState?.hoverSubmit}
            isSubmitting={botState?.isSubmitting}
            hasError={botState?.hasError}
          />
          <div className="space-y-2 text-center">
            <h2 className="font-display text-2xl xl:text-3xl font-extrabold leading-tight tracking-tight bg-gradient-to-r from-white via-slate-100 to-cyan-200 bg-clip-text text-transparent">
              Simplify Your Business Billing
            </h2>
            <p className="text-xs sm:text-sm leading-relaxed text-slate-300 max-w-md mx-auto">
              Manage outlets, warehouses, GST invoices, and real-time cashflow from one bank-grade workspace.
            </p>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-2 text-xs text-purple-100/80">
          <ShieldCheck className="h-4 w-4" />
          <span>Protected with rotating HttpOnly sessions &amp; audit trails</span>
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="lg:col-span-6 min-w-0 flex flex-col justify-between p-4 sm:p-8 lg:p-12 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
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

        <div className="mx-auto w-full max-w-md py-2 sm:py-5">
          <div className="lg:hidden">
            <AnimatedReceiptBot
              variant="compact"
              scene={activeTab ?? 'login'}
              focusField={botState?.focusField}
              hoverSubmit={botState?.hoverSubmit}
              isSubmitting={botState?.isSubmitting}
              hasError={botState?.hasError}
            />
          </div>

          <div className="mb-5 sm:mb-6">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-bp-text">
              {title}
            </h1>
            <p className="mt-1.5 text-sm text-bp-text-secondary">{subtitle}</p>
          </div>

          <div className="bp-animate-in bp-glass rounded-[20px] sm:rounded-[24px] border border-bp-border p-5 sm:p-7 shadow-[var(--bp-shadow-md)]">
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
