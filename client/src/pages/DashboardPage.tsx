import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  PiggyBank,
  Plus,
  TrendingUp,
  Wallet
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getErrorMessage } from '../api/client';
import { analyticsApi } from '../api/endpoints';
import {
  CashflowTrendChart,
  CategorySpendingPieChart,
  IncomeExpenseBarChart
} from '../components/charts/FinanceCharts';
import {
  Badge,
  Card,
  EmptyState,
  LoadingSpinner,
  PageHeader,
  StatCard,
  inputClassName
} from '../components/common/UiPrimitives';
import { useToastStore } from '../store/toastStore';
import { Category, DashboardSummary } from '../types';
import {
  MONTH_NAMES,
  PAYMENT_METHOD_LABELS,
  formatDate,
  formatINR
} from '../utils/format';

export function DashboardPage() {
  const pushToast = useToastStore((s) => s.push);
  const now = new Date();
  const [month, setMonth] = useState(now.getUTCMonth() + 1);
  const [year, setYear] = useState(now.getUTCFullYear());
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const res = await analyticsApi.getDashboard(month, year);
        if (active) setData(res);
      } catch (err) {
        if (active) {
          pushToast({
            title: 'Failed to load dashboard',
            description: getErrorMessage(err),
            variant: 'error'
          });
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [month, year, pushToast]);

  if (loading && !data) {
    return <LoadingSpinner label="Calculating your financial overview..." />;
  }

  const summary = data?.summary;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financial Dashboard"
        subtitle={`Live cashflow summary for ${MONTH_NAMES[month - 1]} ${year}`}
        actions={
          <div className="flex items-center gap-2">
            <select
              aria-label="Select month"
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              className={`${inputClassName} w-36`}
            >
              {MONTH_NAMES.map((name, idx) => (
                <option key={name} value={idx + 1}>
                  {name}
                </option>
              ))}
            </select>
            <select
              aria-label="Select year"
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className={`${inputClassName} w-24`}
            >
              {[now.getUTCFullYear() - 1, now.getUTCFullYear(), now.getUTCFullYear() + 1].map(
                (y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                )
              )}
            </select>
          </div>
        }
      />

      {summary && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <StatCard
            label="Total Balance"
            value={formatINR(summary.totalBalancePaise)}
            hint="All-time net position"
            icon={<Wallet className="h-5 w-5" />}
            tone={summary.totalBalancePaise >= 0 ? 'positive' : 'negative'}
          />
          <StatCard
            label="Monthly Income"
            value={formatINR(summary.monthlyIncomePaise)}
            hint={`${MONTH_NAMES[month - 1]} inflows`}
            icon={<ArrowUpRight className="h-5 w-5" />}
            tone="positive"
          />
          <StatCard
            label="Monthly Expenses"
            value={formatINR(summary.monthlyExpensePaise)}
            hint={`${MONTH_NAMES[month - 1]} outflows`}
            icon={<ArrowDownRight className="h-5 w-5" />}
            tone="negative"
          />
          <StatCard
            label="Monthly Savings"
            value={formatINR(summary.monthlySavingsPaise)}
            hint="Income minus expenses"
            icon={<PiggyBank className="h-5 w-5" />}
            tone={summary.monthlySavingsPaise >= 0 ? 'positive' : 'warning'}
          />
          <StatCard
            label="Savings Rate"
            value={`${summary.savingsRatePercent}%`}
            hint="Target benchmark: 20%+"
            icon={<TrendingUp className="h-5 w-5" />}
            tone={summary.savingsRatePercent >= 20 ? 'positive' : 'warning'}
          />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold">Monthly Cashflow (6 Months)</h2>
              <p className="text-xs text-slate-500">Income vs expense trajectory</p>
            </div>
            <Link
              to="/analytics"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline"
            >
              Deep analytics <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {data && data.monthlyCashflow.length > 0 ? (
            <CashflowTrendChart data={data.monthlyCashflow} />
          ) : (
            <EmptyState
              icon={<TrendingUp className="h-6 w-6" />}
              title="No cashflow data yet"
              description="Add transactions to visualize your 6-month cashflow."
            />
          )}
        </Card>

        <Card className="lg:col-span-5">
          <div className="mb-4">
            <h2 className="text-base font-bold">Spending by Category</h2>
            <p className="text-xs text-slate-500">
              {MONTH_NAMES[month - 1]} {year} expense allocation
            </p>
          </div>
          {data && data.spendingByCategory.length > 0 ? (
            <CategorySpendingPieChart data={data.spendingByCategory} />
          ) : (
            <EmptyState
              icon={<Wallet className="h-6 w-6" />}
              title="No expenses this month"
              description="Expense categories will appear here once recorded."
            />
          )}
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <div className="mb-4">
            <h2 className="text-base font-bold">Income vs Expenses</h2>
            <p className="text-xs text-slate-500">Monthly side-by-side comparison</p>
          </div>
          {data && <IncomeExpenseBarChart data={data.monthlyCashflow} />}
        </Card>

        <Card className="lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold">Recent Transactions</h2>
              <p className="text-xs text-slate-500">Latest ledger entries</p>
            </div>
            <Link
              to="/transactions"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {data && data.recentTransactions.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.recentTransactions.map((tx) => {
                const cat = tx.categoryId as Category;
                return (
                  <div
                    key={tx._id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="h-3 w-3 shrink-0 rounded-full"
                        style={{ backgroundColor: cat?.color || '#64748b' }}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{tx.title}</p>
                        <p className="text-xs text-slate-500">
                          {cat?.name || 'Uncategorized'} •{' '}
                          {PAYMENT_METHOD_LABELS[tx.paymentMethod]} • {formatDate(tx.date)}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`tabular-nums text-sm font-bold ${
                        tx.type === 'income'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {tx.type === 'income' ? '+' : '-'}
                      {formatINR(tx.amountPaise)}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={<Plus className="h-6 w-6" />}
              title="No transactions recorded yet"
              description="Add your first income or expense to populate your dashboard."
              action={
                <Link
                  to="/transactions/new"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white"
                >
                  <Plus className="h-4 w-4" /> Add Transaction
                </Link>
              }
            />
          )}
        </Card>
      </div>

      {data && data.upcomingRecurring.length > 0 && (
        <Card>
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-5 w-5 text-brand-600" />
              <h2 className="text-base font-bold">Upcoming Recurring Payments</h2>
            </div>
            <Link
              to="/recurring"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline"
            >
              Manage schedule <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.upcomingRecurring.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-slate-800"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{item.title}</p>
                  <p className="text-xs text-slate-500">
                    Due {formatDate(item.nextDueDate)} • {item.frequency}
                  </p>
                </div>
                <div className="text-right">
                  <p className="tabular-nums text-sm font-bold">
                    {formatINR(item.amountPaise)}
                  </p>
                  <Badge
                    variant={
                      item.dueStatus === 'overdue'
                        ? 'danger'
                        : item.dueStatus === 'due_soon'
                          ? 'warning'
                          : 'neutral'
                    }
                  >
                    {item.dueStatus === 'overdue'
                      ? 'Overdue'
                      : item.dueStatus === 'due_soon'
                        ? `In ${item.daysUntilDue}d`
                        : `${item.daysUntilDue}d left`}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
