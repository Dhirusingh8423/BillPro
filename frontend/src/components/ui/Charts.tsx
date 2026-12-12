import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCompactINR, formatINR } from '@/lib/format';

export interface RevenuePoint {
  label: string;
  revenuePaise: number;
  expensesPaise: number;
}

export function RevenueAreaChart({ data }: { data: RevenuePoint[] }) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <defs>
            <linearGradient id="bpRevenueGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.34} />
              <stop offset="95%" stopColor="#3B82F6" stopOpacity={0.0} />
            </linearGradient>
            <linearGradient id="bpExpenseGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#06B6D4" stopOpacity={0.26} />
              <stop offset="95%" stopColor="#06B6D4" stopOpacity={0.0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="var(--bp-border)" />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            tick={{ fill: 'var(--bp-text-secondary)', fontSize: 12 }}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tickFormatter={(v: number) => formatCompactINR(v)}
            tick={{ fill: 'var(--bp-text-secondary)', fontSize: 11 }}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: 'var(--bp-surface)',
              borderColor: 'var(--bp-border-strong)',
              borderRadius: '14px',
              boxShadow: 'var(--bp-shadow-md)',
              fontSize: '12px',
              color: 'var(--bp-text-primary)',
            }}
            formatter={(value: number, name: string) => [
              formatINR(value),
              name === 'revenuePaise' ? 'Gross Sales' : 'Expenses',
            ]}
          />
          <Area
            type="monotone"
            dataKey="revenuePaise"
            stroke="#3B82F6"
            strokeWidth={2.5}
            fill="url(#bpRevenueGrad)"
          />
          <Area
            type="monotone"
            dataKey="expensesPaise"
            stroke="#06B6D4"
            strokeWidth={2}
            fill="url(#bpExpenseGrad)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export interface PaymentMixItem {
  name: string;
  amountPaise: number;
  color: string;
}

export function PaymentMixDonut({ data }: { data: PaymentMixItem[] }) {
  const total = data.reduce((sum, item) => sum + item.amountPaise, 0);

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5">
      <div className="relative h-44 w-44 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="amountPaise"
              nameKey="name"
              innerRadius={52}
              outerRadius={74}
              paddingAngle={4}
              strokeWidth={0}
            >
              {data.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                backgroundColor: 'var(--bp-surface)',
                borderColor: 'var(--bp-border)',
                borderRadius: '12px',
                fontSize: '12px',
              }}
              formatter={(value: number) => formatINR(value)}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-bp-text-secondary">
            Total
          </span>
          <span className="font-display text-sm font-bold text-bp-text tabular-nums">
            {formatCompactINR(total)}
          </span>
        </div>
      </div>

      <div className="w-full flex-1 space-y-2.5">
        {data.map((item) => {
          const pct = total > 0 ? Math.round((item.amountPaise / total) * 100) : 0;
          return (
            <div key={item.name} className="flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
                <span className="truncate font-medium text-bp-text">{item.name}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0 tabular-nums">
                <span className="font-semibold text-bp-text">{formatCompactINR(item.amountPaise)}</span>
                <span className="text-bp-text-secondary w-8 text-right">{pct}%</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export interface CategoryBarItem {
  category: string;
  salesPaise: number;
}

export function CategorySalesBarChart({ data }: { data: CategoryBarItem[] }) {
  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
          <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="var(--bp-border)" />
          <XAxis
            dataKey="category"
            axisLine={false}
            tickLine={false}
            tick={{ fill: 'var(--bp-text-secondary)', fontSize: 12 }}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tickFormatter={(v: number) => formatCompactINR(v)}
            tick={{ fill: 'var(--bp-text-secondary)', fontSize: 11 }}
          />
          <Tooltip
            cursor={{ fill: 'var(--bp-primary-muted)' }}
            contentStyle={{
              backgroundColor: 'var(--bp-surface)',
              borderColor: 'var(--bp-border)',
              borderRadius: '12px',
              fontSize: '12px',
            }}
            formatter={(value: number) => [formatINR(value), 'Sales']}
          />
          <Bar dataKey="salesPaise" fill="#7C3AED" radius={[8, 8, 2, 2]} maxBarSize={38} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
