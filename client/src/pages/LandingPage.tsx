import {
  ArrowRight,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Compass,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
  Target,
  TrendingUp,
  Wallet
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { useThemeStore } from '../store/themeStore';

const FEATURES = [
  {
    icon: Wallet,
    title: 'Precision Ledger & Categories',
    desc: 'Track income and expenses across Cash, UPI, Card, and Bank Transfers with custom categories and integer-safe INR math.'
  },
  {
    icon: ShieldCheck,
    title: 'Smart Budget Guardrails',
    desc: 'Set monthly category caps, monitor real-time utilization, compare against last month, and receive proactive threshold alerts.'
  },
  {
    icon: TrendingUp,
    title: 'Transparent Cashflow Forecast',
    desc: 'Rule-based month-end projections combining your trailing spend pace and upcoming recurring bills to warn before shortfalls happen.'
  },
  {
    icon: Target,
    title: 'Goal Milestones',
    desc: 'Fund emergency reserves, travel, gadgets, or education with contribution logs and milestone tracking.'
  },
  {
    icon: CalendarClock,
    title: 'Recurring Bills & Subscriptions',
    desc: 'Never miss rent, EMIs, or OTT renewals—record payments in one click and maintain full payment history.'
  },
  {
    icon: BarChart3,
    title: 'CSV Import & Analytics Reports',
    desc: 'Validate CSV bank exports with automatic duplicate detection, and explore weekly, monthly, and yearly breakdowns.'
  }
];

export function LandingPage() {
  const { user } = useAuthStore();
  const { resolvedTheme, setTheme } = useThemeStore();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slatebg-950 dark:text-slate-100">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-4 py-5 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
            <Compass className="h-5 w-5" />
          </div>
          <span className="text-xl font-extrabold tracking-tight">PennyPilot</span>
        </Link>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
            aria-label="Toggle theme"
            className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slatebg-900 dark:text-slate-300"
          >
            {resolvedTheme === 'dark' ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>

          {user ? (
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700"
            >
              <span>Open Dashboard</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-200/70 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Sign in
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700"
              >
                <span>Get Started</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-20 pt-10 sm:px-6 lg:pt-16">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-50 px-3.5 py-1 text-xs font-semibold text-brand-700 dark:border-brand-800/50 dark:bg-brand-950/50 dark:text-brand-300">
              <Lock className="h-3.5 w-3.5" />
              <span>Private, Rule-Based Personal Cashflow Intelligence</span>
            </div>

            <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-5xl lg:text-6xl">
              Track Every Rupee.{' '}
              <span className="text-brand-600 dark:text-brand-400">
                Understand Every Habit.
              </span>{' '}
              Control Your Financial Future.
            </h1>

            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-slate-600 dark:text-slate-300">
              PennyPilot unifies expense tracking, smart category budgets, savings goals,
              recurring bills, CSV bank imports, and transparent cashflow projections in one
              fast workspace.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to={user ? '/dashboard' : '/register'}
                className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-6 py-3 text-sm font-bold text-white shadow-md transition hover:bg-brand-700"
              >
                <span>{user ? 'Go to Dashboard' : 'Create Free Account'}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              {!user && (
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slatebg-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Sign in to Demo
                </Link>
              )}
            </div>

            <div className="mt-8 flex flex-wrap gap-6 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-brand-600" /> Decimal-safe INR math
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-brand-600" /> Strict user isolation
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-brand-600" /> CSV deduplication
              </span>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-card dark:border-slate-800 dark:bg-slatebg-900">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Cashflow Snapshot
                  </p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums">
                    Real-time Ledger
                  </p>
                </div>
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  MERN + MongoDB
                </span>
              </div>

              <div className="mt-5 space-y-3">
                {[
                  {
                    label: 'Cashflow Forecasting',
                    detail: 'Projected end-of-month balance & shortage risk'
                  },
                  {
                    label: 'Budget Guardrails',
                    detail: 'Instant alerts at 80% & 100% category utilization'
                  },
                  {
                    label: 'Recurring Subscriptions',
                    detail: 'Rent, EMIs & renewals with 1-click ledger posting'
                  },
                  {
                    label: 'CSV Import & Reports',
                    detail: 'Row validation, duplicate fingerprints & clean exports'
                  }
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slatebg-850"
                  >
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      {item.label}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {item.detail}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <section className="mt-20">
          <div className="mb-8 text-center">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Built for Financial Clarity
            </h2>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Every module connects directly to live MongoDB aggregations and validated APIs.
            </p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-soft dark:border-slate-800 dark:bg-slatebg-900"
                >
                  <div className="mb-4 inline-flex rounded-xl bg-brand-50 p-2.5 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {f.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                    {f.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
