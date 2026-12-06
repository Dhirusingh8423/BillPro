import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { EmptyState } from './StateFeedback';
import { TableSkeleton } from './Skeleton';

export interface FilterPillOption {
  label: string;
  value: string;
  count?: number;
}

export interface FilterPillsProps {
  options: FilterPillOption[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

export function FilterPills({ options, value, onChange, className }: FilterPillsProps) {
  return (
    <div className={cn('flex items-center gap-1.5 overflow-x-auto pb-1', className)} role="tablist">
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bp-primary',
              active
                ? 'bg-bp-primary text-white shadow-xs'
                : 'bg-bp-surface border border-bp-border text-bp-text-secondary hover:text-bp-text hover:bg-bp-surface-subtle',
            )}
          >
            <span>{opt.label}</span>
            {typeof opt.count === 'number' && (
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.2 text-[10px] tabular-nums',
                  active ? 'bg-white/20 text-white' : 'bg-bp-surface-subtle text-bp-text-muted',
                )}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export interface ColumnDef<T> {
  key: string;
  header: string;
  align?: 'left' | 'right' | 'center';
  className?: string;
  render: (row: T) => ReactNode;
}

export interface DataTableProps<T> {
  data: T[];
  columns: ColumnDef<T>[];
  keyExtractor: (row: T) => string;
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  onRowClick?: (row: T) => void;
  mobileRender?: (row: T) => ReactNode;
}

export function DataTable<T>({
  data,
  columns,
  keyExtractor,
  loading = false,
  emptyTitle = 'No records found',
  emptyDescription = 'Try adjusting your search or filter criteria.',
  onRowClick,
  mobileRender,
}: DataTableProps<T>) {
  if (loading) {
    return <TableSkeleton rows={5} />;
  }

  if (data.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div className="overflow-hidden rounded-[20px] border border-bp-border bg-bp-surface shadow-[var(--bp-shadow-sm)]">
      {/* Mobile card list when mobileRender is supplied */}
      {mobileRender && (
        <div className="divide-y divide-bp-border md:hidden">
          {data.map((row) => (
            <div
              key={keyExtractor(row)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={cn(
                'p-4 transition-colors',
                onRowClick && 'cursor-pointer hover:bg-bp-surface-subtle/60',
              )}
            >
              {mobileRender(row)}
            </div>
          ))}
        </div>
      )}

      {/* Desktop / Tablet table */}
      <div className={cn('overflow-x-auto', mobileRender && 'hidden md:block')}>
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-bp-border bg-bp-surface-subtle/60">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={cn(
                    'px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-bp-text-secondary whitespace-nowrap',
                    col.align === 'right' && 'text-right',
                    col.align === 'center' && 'text-center',
                    col.className,
                  )}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-bp-border text-sm">
            {data.map((row) => (
              <tr
                key={keyExtractor(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={cn(
                  'transition-colors hover:bg-bp-primary-muted/50',
                  onRowClick && 'cursor-pointer',
                )}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={cn(
                      'px-4 py-3.5 text-bp-text align-middle',
                      col.align === 'right' && 'text-right tabular-nums',
                      col.align === 'center' && 'text-center',
                      col.className,
                    )}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
