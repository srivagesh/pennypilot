import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { formatINR, paiseToRupees } from '../../utils/format';

interface CashflowPoint {
  label: string;
  incomePaise: number;
  expensePaise: number;
  savingsPaise: number;
}

interface CategoryPoint {
  categoryName: string;
  categoryColor: string;
  totalPaise: number;
  sharePercent: number;
}

function rupeeTick(value: number): string {
  if (Math.abs(value) >= 100000) return `₹${(value / 100000).toFixed(1)}L`;
  if (Math.abs(value) >= 1000) return `₹${(value / 1000).toFixed(0)}k`;
  return `₹${value}`;
}

export function CashflowTrendChart({ data }: { data: CashflowPoint[] }) {
  const chartData = data.map((d) => ({
    label: d.label,
    Income: paiseToRupees(d.incomePaise),
    Expenses: paiseToRupees(d.expensePaise),
    Savings: paiseToRupees(d.savingsPaise)
  }));

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="incomeGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
              <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="expenseGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.28} />
              <stop offset="95%" stopColor="#f43f5e" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
          <XAxis dataKey="label" tick={{ fontSize: 12 }} stroke="#94a3b8" />
          <YAxis tickFormatter={rupeeTick} tick={{ fontSize: 12 }} stroke="#94a3b8" />
          <Tooltip
            formatter={(val: number) => formatINR(Math.round(val * 100))}
            contentStyle={{
              borderRadius: 12,
              border: '1px solid #334155',
              backgroundColor: '#0f172a',
              color: '#f8fafc'
            }}
          />
          <Legend />
          <Area
            type="monotone"
            dataKey="Income"
            stroke="#10b981"
            strokeWidth={2.5}
            fill="url(#incomeGrad)"
          />
          <Area
            type="monotone"
            dataKey="Expenses"
            stroke="#f43f5e"
            strokeWidth={2.5}
            fill="url(#expenseGrad)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function IncomeExpenseBarChart({ data }: { data: CashflowPoint[] }) {
  const chartData = data.map((d) => ({
    label: d.label,
    Income: paiseToRupees(d.incomePaise),
    Expenses: paiseToRupees(d.expensePaise)
  }));

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
          <XAxis dataKey="label" tick={{ fontSize: 12 }} stroke="#94a3b8" />
          <YAxis tickFormatter={rupeeTick} tick={{ fontSize: 12 }} stroke="#94a3b8" />
          <Tooltip
            formatter={(val: number) => formatINR(Math.round(val * 100))}
            contentStyle={{
              borderRadius: 12,
              border: '1px solid #334155',
              backgroundColor: '#0f172a',
              color: '#f8fafc'
            }}
          />
          <Legend />
          <Bar dataKey="Income" fill="#10b981" radius={[6, 6, 0, 0]} />
          <Bar dataKey="Expenses" fill="#f43f5e" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SavingsLineChart({ data }: { data: CashflowPoint[] }) {
  const chartData = data.map((d) => ({
    label: d.label,
    Savings: paiseToRupees(d.savingsPaise)
  }));

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
          <XAxis dataKey="label" tick={{ fontSize: 12 }} stroke="#94a3b8" />
          <YAxis tickFormatter={rupeeTick} tick={{ fontSize: 12 }} stroke="#94a3b8" />
          <Tooltip
            formatter={(val: number) => formatINR(Math.round(val * 100))}
            contentStyle={{
              borderRadius: 12,
              border: '1px solid #334155',
              backgroundColor: '#0f172a',
              color: '#f8fafc'
            }}
          />
          <Line
            type="monotone"
            dataKey="Savings"
            stroke="#06b6d4"
            strokeWidth={3}
            dot={{ r: 4, fill: '#06b6d4' }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CategorySpendingPieChart({ data }: { data: CategoryPoint[] }) {
  const chartData = data.map((c) => ({
    name: c.categoryName,
    value: paiseToRupees(c.totalPaise),
    color: c.categoryColor,
    share: c.sharePercent
  }));

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={chartData}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            innerRadius={56}
            outerRadius={92}
            paddingAngle={3}
          >
            {chartData.map((entry) => (
              <Cell key={entry.name} fill={entry.color} />
            ))}
          </Pie>
          <Tooltip
            formatter={(val: number) => formatINR(Math.round(val * 100))}
            contentStyle={{
              borderRadius: 12,
              border: '1px solid #334155',
              backgroundColor: '#0f172a',
              color: '#f8fafc'
            }}
          />
          <Legend />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
