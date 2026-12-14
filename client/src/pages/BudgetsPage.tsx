import { AlertTriangle, Edit2, Plus, Trash2, Wallet } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { getErrorMessage } from '../api/client';
import { budgetApi, categoryApi } from '../api/endpoints';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  LoadingSpinner,
  Modal,
  PageHeader,
  inputClassName
} from '../components/common/UiPrimitives';
import { useToastStore } from '../store/toastStore';
import { BudgetWithStats, Category } from '../types';
import { MONTH_NAMES, formatINR, paiseToRupees } from '../utils/format';

export function BudgetsPage() {
  const pushToast = useToastStore((s) => s.push);
  const now = new Date();
  const [month, setMonth] = useState(now.getUTCMonth() + 1);
  const [year, setYear] = useState(now.getUTCFullYear());
  const [budgets, setBudgets] = useState<BudgetWithStats[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<BudgetWithStats | null>(null);
  const [categoryId, setCategoryId] = useState('');
  const [limit, setLimit] = useState('');
  const [threshold, setThreshold] = useState('80');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [budgetList, catList] = await Promise.all([
        budgetApi.list(month, year),
        categoryApi.list('expense')
      ]);
      setBudgets(budgetList);
      setCategories(catList);
    } catch (err) {
      pushToast({
        title: 'Failed to load budgets',
        description: getErrorMessage(err),
        variant: 'error'
      });
    } finally {
      setLoading(false);
    }
  }, [month, year, pushToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreateModal = () => {
    setEditing(null);
    const usedIds = new Set(budgets.map((b) => b.categoryId));
    const available = categories.find((c) => !usedIds.has(c._id)) || categories[0];
    setCategoryId(available?._id || '');
    setLimit('');
    setThreshold('80');
    setModalOpen(true);
  };

  const openEditModal = (b: BudgetWithStats) => {
    setEditing(b);
    setCategoryId(b.categoryId);
    setLimit(String(paiseToRupees(b.limitPaise)));
    setThreshold(String(b.alertThresholdPercent));
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await budgetApi.update(editing.id, {
          limit: Number(limit),
          alertThresholdPercent: Number(threshold)
        });
        pushToast({ title: 'Budget updated', variant: 'success' });
      } else {
        await budgetApi.create({
          categoryId,
          month,
          year,
          limit: Number(limit),
          alertThresholdPercent: Number(threshold)
        });
        pushToast({ title: 'Budget created', variant: 'success' });
      }
      setModalOpen(false);
      void loadData();
    } catch (err) {
      pushToast({
        title: 'Budget save failed',
        description: getErrorMessage(err),
        variant: 'error'
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (b: BudgetWithStats) => {
    if (!window.confirm(`Delete ${b.categoryName} budget?`)) return;
    try {
      await budgetApi.remove(b.id);
      pushToast({ title: 'Budget deleted', variant: 'success' });
      void loadData();
    } catch (err) {
      pushToast({
        title: 'Delete failed',
        description: getErrorMessage(err),
        variant: 'error'
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Smart Budgets"
        subtitle="Set category spending limits, track utilization, and compare against last month."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              className={`${inputClassName} w-36`}
            >
              {MONTH_NAMES.map((name, i) => (
                <option key={name} value={i + 1}>
                  {name}
                </option>
              ))}
            </select>
            <select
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
            <Button onClick={openCreateModal}>
              <Plus className="h-4 w-4" /> Set Budget
            </Button>
          </div>
        }
      />

      {loading ? (
        <LoadingSpinner label="Loading category budgets..." />
      ) : budgets.length === 0 ? (
        <EmptyState
          icon={<Wallet className="h-6 w-6" />}
          title={`No budgets for ${MONTH_NAMES[month - 1]} ${year}`}
          description="Create monthly category limits to get automatic warnings when spending approaches your threshold."
          action={
            <Button onClick={openCreateModal}>
              <Plus className="h-4 w-4" /> Create First Budget
            </Button>
          }
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {budgets.map((b) => {
            const clampedBar = Math.min(100, b.utilizationPercent);
            const barColor =
              b.status === 'exceeded'
                ? 'bg-rose-500'
                : b.status === 'warning'
                  ? 'bg-amber-500'
                  : 'bg-emerald-500';

            return (
              <Card key={b.id} className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className="h-4 w-4 rounded-full"
                      style={{ backgroundColor: b.categoryColor }}
                    />
                    <div>
                      <h3 className="text-base font-bold">{b.categoryName}</h3>
                      <p className="text-xs text-slate-500">
                        Alert threshold: {b.alertThresholdPercent}%
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge
                      variant={
                        b.status === 'exceeded'
                          ? 'danger'
                          : b.status === 'warning'
                            ? 'warning'
                            : 'success'
                      }
                    >
                      {b.utilizationPercent}% used
                    </Badge>
                    <button
                      type="button"
                      onClick={() => openEditModal(b)}
                      aria-label={`Edit ${b.categoryName} budget`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                    >
                      <Edit2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(b)}
                      aria-label={`Delete ${b.categoryName} budget`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex justify-between text-sm">
                    <span className="font-semibold tabular-nums">
                      Spent: {formatINR(b.spentPaise)}
                    </span>
                    <span className="text-slate-500 tabular-nums">
                      Limit: {formatINR(b.limitPaise)}
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all ${barColor}`}
                      style={{ width: `${clampedBar}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                  <span
                    className={`font-semibold tabular-nums ${
                      b.remainingPaise < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {b.remainingPaise >= 0
                      ? `Remaining: ${formatINR(b.remainingPaise)}`
                      : `Over by: ${formatINR(Math.abs(b.remainingPaise))}`}
                  </span>
                  <span className="text-slate-500 tabular-nums">
                    Last month: {formatINR(b.previousMonthSpentPaise)} (
                    {b.monthOverMonthDeltaPaise >= 0 ? '+' : ''}
                    {formatINR(b.monthOverMonthDeltaPaise)})
                  </span>
                </div>

                {b.status !== 'ok' && (
                  <div
                    className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium ${
                      b.status === 'exceeded'
                        ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                        : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                    }`}
                  >
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>
                      {b.status === 'exceeded'
                        ? 'Spending has exceeded this monthly budget limit.'
                        : 'Spending is approaching your configured monthly budget limit.'}
                    </span>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.categoryName} Budget` : 'Create Monthly Budget'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {!editing && (
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Expense Category
              </label>
              <select
                required
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className={inputClassName}
              >
                {categories.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Monthly Spending Limit (₹)
            </label>
            <input
              type="number"
              required
              min="1"
              step="0.01"
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
              placeholder="8000"
              className={inputClassName}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Warning Threshold (%)
            </label>
            <input
              type="number"
              required
              min="1"
              max="100"
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              className={inputClassName}
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Update Budget' : 'Save Budget'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
