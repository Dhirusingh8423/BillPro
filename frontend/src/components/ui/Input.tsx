import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { cn } from '@/lib/cn';

interface FieldWrapperProps {
  id: string;
  label?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}

export function FieldWrapper({
  id,
  label,
  hint,
  error,
  required,
  children,
  className,
}: FieldWrapperProps) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label && (
        <label htmlFor={id} className="text-xs font-semibold text-bp-text">
          {label}
          {required && <span className="ml-0.5 text-bp-danger">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs font-medium text-bp-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-bp-text-secondary">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  leftIcon?: ReactNode;
  rightElement?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { id, label, hint, error, leftIcon, rightElement, required, className, ...props },
  ref,
) {
  const autoId = useId();
  const fieldId = id ?? autoId;

  return (
    <FieldWrapper id={fieldId} label={label} hint={hint} error={error} required={required}>
      <div className="relative flex items-center">
        {leftIcon && (
          <span className="pointer-events-none absolute left-3.5 text-bp-text-secondary">
            {leftIcon}
          </span>
        )}
        <input
          ref={ref}
          id={fieldId}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined}
          className={cn(
            'h-10 w-full rounded-[12px] border bg-bp-surface px-3.5 text-sm text-bp-text placeholder:text-bp-text-muted transition-colors',
            'focus:outline-none focus:ring-2 focus:ring-bp-primary/25 focus:border-bp-primary',
            'disabled:bg-bp-surface-subtle disabled:cursor-not-allowed disabled:opacity-65',
            error ? 'border-bp-danger focus:ring-bp-danger/20 focus:border-bp-danger' : 'border-bp-border',
            leftIcon && 'pl-10',
            rightElement && 'pr-10',
            className,
          )}
          {...props}
        />
        {rightElement && <div className="absolute right-2.5 flex items-center">{rightElement}</div>}
      </div>
    </FieldWrapper>
  );
});

export interface SearchInputProps extends Omit<InputProps, 'leftIcon'> {
  onClear?: () => void;
}

export const SearchInput = forwardRef<HTMLInputElement, SearchInputProps>(function SearchInput(
  { value, onClear, className, ...props },
  ref,
) {
  const hasValue = typeof value === 'string' ? value.length > 0 : Boolean(value);
  return (
    <Input
      ref={ref}
      value={value}
      leftIcon={<Search className="h-4 w-4" />}
      rightElement={
        hasValue && onClear ? (
          <button
            type="button"
            onClick={onClear}
            aria-label="Clear search"
            className="rounded-full p-1 text-bp-text-secondary hover:bg-bp-surface-subtle hover:text-bp-text cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : undefined
      }
      className={cn('bg-bp-surface', className)}
      {...props}
    />
  );
});

export interface SelectOption {
  label: string;
  value: string;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: string;
  error?: string;
  options: SelectOption[];
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { id, label, hint, error, options, required, className, ...props },
  ref,
) {
  const autoId = useId();
  const fieldId = id ?? autoId;

  return (
    <FieldWrapper id={fieldId} label={label} hint={hint} error={error} required={required}>
      <div className="relative">
        <select
          ref={ref}
          id={fieldId}
          aria-invalid={Boolean(error)}
          className={cn(
            'h-10 w-full appearance-none rounded-[12px] border bg-bp-surface pl-3.5 pr-9 text-sm text-bp-text transition-colors',
            'focus:outline-none focus:ring-2 focus:ring-bp-primary/25 focus:border-bp-primary',
            error ? 'border-bp-danger' : 'border-bp-border',
            className,
          )}
          {...props}
        >
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-bp-text-secondary" />
      </div>
    </FieldWrapper>
  );
});

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { id, label, hint, error, required, className, ...props },
  ref,
) {
  const autoId = useId();
  const fieldId = id ?? autoId;

  return (
    <FieldWrapper id={fieldId} label={label} hint={hint} error={error} required={required}>
      <textarea
        ref={ref}
        id={fieldId}
        aria-invalid={Boolean(error)}
        className={cn(
          'min-h-[88px] w-full rounded-[12px] border bg-bp-surface px-3.5 py-2.5 text-sm text-bp-text placeholder:text-bp-text-muted transition-colors',
          'focus:outline-none focus:ring-2 focus:ring-bp-primary/25 focus:border-bp-primary',
          error ? 'border-bp-danger' : 'border-bp-border',
          className,
        )}
        {...props}
      />
    </FieldWrapper>
  );
});

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
}

export function Switch({ checked, onChange, label, description, disabled }: SwitchProps) {
  return (
    <label className={cn('inline-flex items-center gap-3 cursor-pointer', disabled && 'opacity-60 cursor-not-allowed')}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 rounded-full p-0.5 transition-colors duration-200 cursor-pointer',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bp-primary focus-visible:ring-offset-2 focus-visible:ring-offset-bp-bg',
          checked ? 'bg-bp-primary' : 'bg-bp-border-strong',
        )}
      >
        <span
          className={cn(
            'inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200',
            checked ? 'translate-x-5' : 'translate-x-0',
          )}
        />
      </button>
      {(label || description) && (
        <span className="flex flex-col">
          {label && <span className="text-sm font-medium text-bp-text">{label}</span>}
          {description && <span className="text-xs text-bp-text-secondary">{description}</span>}
        </span>
      )}
    </label>
  );
}
