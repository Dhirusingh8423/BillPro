import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { IconButton } from './Button';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: 'sm' | 'md' | 'lg';
  footer?: ReactNode;
  children: ReactNode;
}

const modalSizes = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
};

export function Modal({
  open,
  onClose,
  title,
  description,
  size = 'md',
  footer,
  children,
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div
        className="fixed inset-0 bg-[#0E0D16]/55 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={cn(
          'relative z-10 w-full rounded-t-[24px] sm:rounded-[24px] border border-bp-border bg-bp-surface shadow-[var(--bp-shadow-lg)] bp-animate-in',
          'max-h-[90dvh] flex flex-col overflow-hidden',
          modalSizes[size],
        )}
      >
        <div className="flex items-start justify-between gap-3 border-b border-bp-border px-4 sm:px-6 py-4">
          <div className="min-w-0">
            <h2 id="modal-title" className="font-display text-base sm:text-lg font-bold text-bp-text">
              {title}
            </h2>
            {description && <p className="mt-0.5 text-xs text-bp-text-secondary">{description}</p>}
          </div>
          <IconButton variant="ghost" size="sm" aria-label="Close modal" onClick={onClose}>
            <X className="h-4 w-4" />
          </IconButton>
        </div>
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-bp-border bg-bp-surface-subtle/50 px-4 sm:px-6 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-4">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  side?: 'right' | 'left';
  footer?: ReactNode;
  children: ReactNode;
}

export function Drawer({
  open,
  onClose,
  title,
  description,
  side = 'right',
  footer,
  children,
}: DrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
      <div
        className="fixed inset-0 bg-[#0E0D16]/55 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className={cn(
          'relative z-10 flex h-full w-full max-w-md flex-col border-bp-border bg-bp-surface shadow-[var(--bp-shadow-lg)]',
          side === 'right' ? 'ml-auto border-l' : 'mr-auto border-r',
        )}
      >
        <div className="flex items-start justify-between gap-3 border-b border-bp-border px-4 sm:px-6 py-4">
          <div className="min-w-0">
            <h2 id="drawer-title" className="font-display text-base sm:text-lg font-bold text-bp-text">
              {title}
            </h2>
            {description && <p className="mt-0.5 text-xs text-bp-text-secondary">{description}</p>}
          </div>
          <IconButton variant="ghost" size="sm" aria-label="Close drawer" onClick={onClose}>
            <X className="h-4 w-4" />
          </IconButton>
        </div>
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-bp-border bg-bp-surface-subtle/50 px-4 sm:px-6 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-4">
            {footer}
          </div>
        )}
      </aside>
    </div>
  );
}
