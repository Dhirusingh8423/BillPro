import { create } from 'zustand';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { cn } from '@/lib/cn';

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
}

interface ToastState {
  toasts: ToastItem[];
  push: (toast: Omit<ToastItem, 'id'>) => void;
  dismiss: (id: string) => void;
}

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  push: (toast) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((state) => ({ toasts: [...state.toasts.slice(-3), { ...toast, id }] }));
    setTimeout(() => {
      set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
    }, 4200);
  },
  dismiss: (id) => set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
}));

export function toast(title: string, options?: { description?: string; variant?: ToastVariant }) {
  useToastStore.getState().push({
    title,
    description: options?.description,
    variant: options?.variant ?? 'info',
  });
}

const variantIcons: Record<ToastVariant, typeof CheckCircle2> = {
  success: CheckCircle2,
  error: XCircle,
  warning: AlertTriangle,
  info: Info,
};

const variantColors: Record<ToastVariant, string> = {
  success: 'text-bp-success bg-bp-success-soft',
  error: 'text-bp-danger bg-bp-danger-soft',
  warning: 'text-bp-warning bg-bp-warning-soft',
  info: 'text-bp-primary bg-bp-primary-light',
};

export function Toaster() {
  const { toasts, dismiss } = useToastStore();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 md:bottom-5 right-4 left-4 sm:left-auto sm:w-96 z-[60] flex flex-col gap-2.5 pointer-events-none"
    >
      {toasts.map((item) => {
        const Icon = variantIcons[item.variant];
        return (
          <div
            key={item.id}
            className="pointer-events-auto flex items-start gap-3 rounded-[16px] border border-bp-border bg-bp-surface p-3.5 shadow-[var(--bp-shadow-lg)] bp-animate-in"
          >
            <div className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-xl', variantColors[item.variant])}>
              <Icon className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-bp-text">{item.title}</p>
              {item.description && (
                <p className="mt-0.5 text-xs text-bp-text-secondary">{item.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              aria-label="Dismiss notification"
              className="rounded-lg p-1 text-bp-text-muted hover:bg-bp-surface-subtle hover:text-bp-text cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
