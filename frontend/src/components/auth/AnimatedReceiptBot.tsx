import { useState, type MouseEvent } from 'react';
import { ArrowDown, CheckCircle2, Lock, Sparkles } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface ReceiptBotState {
  focusField?: 'email' | 'password' | 'text' | null;
  hoverSubmit?: boolean;
  isSubmitting?: boolean;
  hasError?: boolean;
}

interface AnimatedReceiptBotProps extends ReceiptBotState {
  variant?: 'hero' | 'compact';
  scene?: 'login' | 'register';
}

export function AnimatedReceiptBot({
  focusField = null,
  hoverSubmit = false,
  isSubmitting = false,
  hasError = false,
  variant = 'hero',
  scene = 'login',
}: AnimatedReceiptBotProps) {
  const [parallax, setParallax] = useState({ x: 0, y: 0 });
  const isPassword = focusField === 'password';
  const isEmail = focusField === 'email' || focusField === 'text';

  const primarySrc =
    scene === 'register' ? '/assets/workspace-coffee.png' : '/assets/workspace-laptop.png';
  const primaryAlt =
    scene === 'register'
      ? 'Business owner standing with coffee and plant'
      : 'Person sitting on a chair working comfortably on a laptop';

  const statusLabel = isSubmitting
    ? 'Signing you in...'
    : isPassword
      ? 'Password protected'
      : isEmail
        ? 'Enter your email'
        : hoverSubmit
          ? 'Ready to sign in'
          : scene === 'register'
            ? '1-Min Workspace Setup'
            : 'Sign in below';

  const postureClass = isSubmitting
    ? 'scale-[1.03] -translate-y-1'
    : isPassword
      ? '-translate-y-0.5 -rotate-[1.5deg] scale-[0.99]'
      : isEmail || hoverSubmit
        ? 'translate-y-1 rotate-[1.4deg] scale-[1.02]'
        : 'translate-y-0 rotate-0 scale-100';

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setParallax({ x: nx * 12, y: ny * 10 });
  };

  if (variant === 'compact') {
    return (
      <div className="relative mx-auto mb-2 flex flex-col items-center select-none bp-animate-in">
        {/* Soft Lavender Stage Behind Character (No Boxy Card) */}
        <div className="relative flex h-[176px] sm:h-[214px] w-full max-w-[300px] sm:max-w-[340px] items-end justify-center">
          {/* Ambient radial glow */}
          <div
            aria-hidden="true"
            className={cn(
              'pointer-events-none absolute inset-x-6 bottom-3 top-2 rounded-full blur-2xl transition-colors duration-500',
              isPassword
                ? 'bg-violet-500/20 dark:bg-violet-400/25'
                : 'bg-amber-400/20 dark:bg-violet-500/20',
            )}
          />
          {/* Dark-mode soft backdrop spotlight so black-ink lines stay crisp */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-4 bottom-2 top-3 hidden rounded-[32px] bg-[#ECEBF7]/95 shadow-lg dark:block"
          />

          {/* Floating Status Pill */}
          <div
            className={cn(
              'bp-bot-float-delayed absolute right-1 top-1 z-20 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold shadow-sm backdrop-blur-md transition-all duration-300',
              hasError
                ? 'border-bp-danger/30 bg-bp-surface/95 text-bp-danger'
                : isPassword
                  ? 'border-bp-primary/30 bg-bp-surface/95 text-bp-primary'
                  : 'border-bp-border bg-bp-surface/95 text-bp-text',
            )}
          >
            {isPassword ? (
              <Lock className="h-3 w-3 text-bp-primary" />
            ) : (
              <Sparkles className="h-3 w-3 text-amber-500" />
            )}
            <span>{statusLabel}</span>
          </div>

          {/* Grounded Elliptical Shadow */}
          <div
            aria-hidden="true"
            className="bp-shadow-breathe pointer-events-none absolute bottom-1 h-3 w-44 rounded-full bg-bp-primary-dark/25 blur-[4px]"
          />

          {/* Prominent Breathing & Reactive Character */}
          <div className={cn('relative z-10 h-full w-full transition-transform duration-500 ease-out', postureClass)}>
            <img
              src={primarySrc}
              alt={primaryAlt}
              className="bp-char-breathe h-full w-full object-contain mix-blend-multiply dark:mix-blend-normal"
              loading="eager"
            />
          </div>
        </div>

        {/* Subtle Guiding Cue Toward Email / Login Form */}
        {!isEmail && !isPassword && !isSubmitting && (
          <div className="bp-guide-nudge -mt-1 mb-1 inline-flex items-center gap-1 rounded-full bg-bp-primary-light/80 px-2.5 py-0.5 text-[10px] font-bold text-bp-primary-dark dark:text-bp-primary">
            <ArrowDown className="h-3 w-3" />
            <span>{hoverSubmit ? 'Click Sign In' : 'Enter credentials below'}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className="relative mx-auto flex w-full max-w-[440px] flex-col items-center py-2 select-none"
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setParallax({ x: 0, y: 0 })}
    >
      {/* Floating Live Status Pill */}
      <div
        className="bp-bot-float-delayed absolute right-2 top-0 z-30 flex items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-md shadow-lg transition-transform duration-300"
        style={{
          transform: `translate3d(${parallax.x * -0.45}px, ${parallax.y * -0.45}px, 0)`,
        }}
      >
        {isPassword ? (
          <Lock className="h-3.5 w-3.5 text-amber-300" />
        ) : (
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
        )}
        <span>{statusLabel}</span>
      </div>

      {/* Main Character Stage (Large, Prominent, Integrated) */}
      <div
        className="relative flex h-[280px] xl:h-[320px] w-full items-center justify-center transition-transform duration-300 ease-out"
        style={{
          transform: `translate3d(${parallax.x * 0.5}px, ${parallax.y * 0.5}px, 0)`,
        }}
      >
        {/* Layered Soft Lavender Spotlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-4 overflow-hidden rounded-[36px] bg-[#ECEBF7]/95 shadow-[0_30px_60px_-15px_rgba(15,10,40,0.5)]"
        />

        {/* Secondary Companion Illustration (Subtle Offset Badge on Desktop) */}
        <div
          className="bp-bot-float-delayed absolute -bottom-3 -left-2 z-20 hidden xl:flex h-28 w-28 items-center justify-center overflow-hidden rounded-[22px] border border-white/40 bg-[#ECEBF7] p-2.5 shadow-[0_18px_36px_-10px_rgba(15,10,40,0.45)]"
          style={{
            transform: `translate3d(${parallax.x * -0.55}px, ${parallax.y * -0.55}px, 0)`,
          }}
        >
          <img
            src={
              scene === 'register' ? '/assets/workspace-laptop.png' : '/assets/workspace-coffee.png'
            }
            alt="BillPro workspace companion"
            className="h-full w-full rounded-[14px] object-contain mix-blend-multiply"
            loading="eager"
          />
        </div>

        {/* Grounded Shadow */}
        <div
          aria-hidden="true"
          className="bp-shadow-breathe pointer-events-none absolute bottom-7 h-4 w-56 rounded-full bg-[#2E1065]/25 blur-sm"
        />

        {/* Hero Sitting Character */}
        <div
          className={cn(
            'relative z-10 flex h-[82%] w-[82%] items-center justify-center overflow-hidden rounded-[24px] transition-transform duration-500 ease-out',
            postureClass,
          )}
        >
          <img
            src={primarySrc}
            alt={primaryAlt}
            className="bp-char-breathe h-full w-full object-contain mix-blend-multiply"
            loading="eager"
          />
        </div>
      </div>
    </div>
  );
}
