import {
  AlertTriangle,
  BarChart3,
  Info,
  ShieldAlert,
  TrendingUp
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { getErrorMessage } from '../api/client';
import { analyticsApi } from '../api/endpoints';
import {
  CashflowTrendChart,
  CategorySpendingPieChart,
  IncomeExpenseBarChart,
  SavingsLineChart
} from '../components/charts/FinanceCharts';
import {
  Badge,
  Card,
  EmptyState,
  LoadingSpinner,
  PageHeader,
  StatCard
} from '../components/common/UiPrimitives';
import { useToastStore } from '../store/toastStore';
import { AnalyticsReport, CashflowForecast } from '../types';
import { PAYMENT_METHOD_LABELS, formatDate, formatINR } from '../utils/format';

export function AnalyticsPage() {
  const pushToast = useToastStore((s) => s.push);
  const [period, setPeriod] = useState<'weekly' | 'monthly' | 'yearly'>('monthly');
  const [report, setReport] = useState<AnalyticsReport | null>(null);
  const [forecast, setForecast] = useState<CashflowForecast | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const [rep, fc] = await Promise.all([
          analyticsApi.getReports(period),
          analyticsApi.getForecast()
        ]);
        if (active) {
          setReport(rep);
          setForecast(fc);
        }
      } catch (err) {
        if (active) {
          pushToast({
            title: 'Failed to load analytics',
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
  }, [period, pushToast]);

  if (loading && !report) {
    return <LoadingSpinner label="Running analytics and cashflow projections..." />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financial Analytics & Forecasting"
        subtitle="Weekly, monthly, and yearly breakdowns paired with rule-based month-end cashflow projections."
        actions={
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slatebg-900">
            {(['weekly', 'monthly', 'yearly'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-bold capitalize transition ${
                  period === p
                    ? 'bg-brand-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        }
      />

      {/* Rule-Based Cashflow Forecast */}
      {forecast && (
        <Card className="border-brand-200/80 dark:border-brand-900/50">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-brand-600" />
              <h2 className="text-lg font-bold">Cashflow Forecast (Current Month)</h2>
              <Badge variant="info">PROJECTION • NOT GUARANTEED</Badge>
            </div>
            <span className="text-xs text-slate-500">
              {forecast.period.remainingDaysInMonth} day(s) remaining in cycle
            </span>
          </div>

          <div
            className={`mb-5 flex items-start gap-2.5 rounded-xl border p-3.5 text-sm ${
              forecast.shortageAlert.severity === 'critical'
                ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200'
                : forecast.shortageAlert.severity === 'warning'
                  ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200'
            }`}
          >
            {forecast.shortageAlert.hasRisk ? (
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
            ) : (
              <Info className="mt-0.5 h-5 w-5 shrink-0" />
            )}
            <div>
              <p className="font-semibold">{forecast.shortageAlert.message}</p>
              <p className="mt-0.5 text-xs opacity-85">{forecast.disclaimer}</p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Est. Month-End Balance (Proj.)"
              value={formatINR(forecast.metrics.estimatedEndOfMonthBalancePaise)}
              hint={`Current balance: ${formatINR(forecast.metrics.currentBalancePaise)}`}
              tone={
                forecast.metrics.estimatedEndOfMonthBalancePaise >= 0
                  ? 'positive'
                  : 'negative'
              }
            />
            <StatCard
              label="Expected Upcoming Expenses"
              value={formatINR(forecast.metrics.expectedUpcomingExpensesPaise)}
              hint={`Recurring: ${formatINR(
                forecast.metrics.expectedUpcomingRecurringExpensesPaise
              )}`}
              tone="warning"
            />
            <StatCard
              label="Avg. Monthly Savings"
              value={formatINR(forecast.metrics.averageMonthlySavingsPaise)}
              hint="Trailing 3-month baseline"
              tone={
                forecast.metrics.averageMonthlySavingsPaise >= 0
                  ? 'positive'
                  : 'negative'
              }
            />
            <StatCard
              label="Projected Discretionary Spend"
              value={formatINR(forecast.metrics.projectedDiscretionaryRemainingPaise)}
              hint="Non-recurring pace × remaining days"
              tone="neutral"
            />
          </div>

          <div className="mt-4 grid gap-4 border-t border-slate-100 pt-4 dark:border-slate-800 lg:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                Forecast Methodology
              </p>
              <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                {forecast.methodology.map((line) => (
                  <li key={line}>• {line}</li>
                ))}
              </ul>
            </div>

            {forecast.upcomingItems.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Scheduled Items Included This Month
                </p>
                <div className="space-y-1.5">
                  {forecast.upcomingItems.map((u) => (
                    <div
                      key={u.id}
                      className="flex items-center justify-between text-xs"
                    >
                      <span>
                        {u.title} ({formatDate(u.nextDueDate)})
                      </span>
                      <span className="font-bold tabular-nums">
                        {u.type === 'income' ? '+' : '-'}
                        {formatINR(u.amountPaise)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Card>
      )}

      {/* Month-over-Month Comparison */}
      {report && (
        <div className="grid gap-4 md:grid-cols-3">
          <StatCard
            label={`Income (${report.monthOverMonth.currentLabel})`}
            value={formatINR(report.monthOverMonth.income.currentPaise)}
            hint={`vs ${report.monthOverMonth.previousLabel}: ${formatINR(
              report.monthOverMonth.income.previousPaise
            )} (${report.monthOverMonth.income.deltaPercent >= 0 ? '+' : ''}${
              report.monthOverMonth.income.deltaPercent
            }%)`}
            tone="positive"
          />
          <StatCard
            label={`Expenses (${report.monthOverMonth.currentLabel})`}
            value={formatINR(report.monthOverMonth.expense.currentPaise)}
            hint={`vs ${report.monthOverMonth.previousLabel}: ${formatINR(
              report.monthOverMonth.expense.previousPaise
            )} (${report.monthOverMonth.expense.deltaPercent >= 0 ? '+' : ''}${
              report.monthOverMonth.expense.deltaPercent
            }%)`}
            tone="negative"
          />
          <StatCard
            label={`Net Savings (${report.monthOverMonth.currentLabel})`}
            value={formatINR(report.monthOverMonth.savings.currentPaise)}
            hint={`Delta vs last month: ${
              report.monthOverMonth.savings.deltaPaise >= 0 ? '+' : ''
            }${formatINR(report.monthOverMonth.savings.deltaPaise)}`}
            tone={
              report.monthOverMonth.savings.currentPaise >= 0
                ? 'positive'
                : 'warning'
            }
          />
        </div>
      )}

      {report && (
        <>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <h3 className="mb-1 text-base font-bold capitalize">
                {period} Income vs Expense Comparison
              </h3>
              <p className="mb-4 text-xs text-slate-500">
                Grouped period totals in INR
              </p>
              <IncomeExpenseBarChart data={report.trends} />
            </Card>

            <Card>
              <h3 className="mb-1 text-base font-bold capitalize">
                {period} Net Savings Trend
              </h3>
              <p className="mb-4 text-xs text-slate-500">
                Surplus or deficit movement over time
              </p>
              <SavingsLineChart data={report.trends} />
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <h3 className="mb-1 text-base font-bold">Cashflow Trajectory</h3>
              <p className="mb-4 text-xs text-slate-500">
                Area comparison across selected {period} horizon
              </p>
              <CashflowTrendChart data={report.trends} />
            </Card>

            <Card className="lg:col-span-5">
              <h3 className="mb-1 text-base font-bold">Category Distribution</h3>
              <p className="mb-4 text-xs text-slate-500">
                Share of total expenses in period
              </p>
              {report.categoryAnalysis.length > 0 ? (
                <CategorySpendingPieChart data={report.categoryAnalysis} />
              ) : (
                <EmptyState
                  icon={<BarChart3 className="h-6 w-6" />}
                  title="No expense data in period"
                  description="Expense distribution will render once transactions exist."
                />
              )}
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <h3 className="mb-4 text-base font-bold">Highest Spending Categories</h3>
              {report.highestSpendingCategories.length === 0 ? (
                <p className="text-sm text-slate-500">No expense categories recorded.</p>
              ) : (
                <div className="space-y-3">
                  {report.highestSpendingCategories.map((c) => (
                    <div key={c.categoryId} className="space-y-1">
                      <div className="flex justify-between text-sm">
                        <span className="font-semibold">
                          {c.categoryName}{' '}
                          <span className="text-xs font-normal text-slate-400">
                            ({c.count} tx)
                          </span>
                        </span>
                        <span className="font-bold tabular-nums">
                          {formatINR(c.totalPaise)} ({c.sharePercent}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${c.sharePercent}%`,
                            backgroundColor: c.categoryColor
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card>
              <h3 className="mb-4 text-base font-bold">Payment Method Breakdown</h3>
              {report.paymentMethodBreakdown.length === 0 ? (
                <p className="text-sm text-slate-500">No payment data in period.</p>
              ) : (
                <div className="space-y-3">
                  {report.paymentMethodBreakdown.map((pm) => (
                    <div
                      key={pm.paymentMethod}
                      className="flex items-center justify-between rounded-xl border border-slate-100 p-3 dark:border-slate-800"
                    >
                      <div>
                        <p className="text-sm font-semibold">
                          {PAYMENT_METHOD_LABELS[pm.paymentMethod]}
                        </p>
                        <p className="text-xs text-slate-500">
                          {pm.count} transaction(s)
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold tabular-nums">
                          {formatINR(pm.totalPaise)}
                        </p>
                        <p className="text-xs text-slate-500">{pm.sharePercent}%</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </>
      )}

      {!forecast && (
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <AlertTriangle className="h-4 w-4" />
          <span>Forecast unavailable</span>
        </div>
      )}
    </div>
  );
}
