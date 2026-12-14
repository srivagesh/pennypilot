import { Plus, PiggyBank, Target, Trash2 } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { getErrorMessage } from '../api/client';
import { goalApi } from '../api/endpoints';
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
import { FinancialGoal, GoalCategory } from '../types';
import { formatDate, formatINR } from '../utils/format';

const GOAL_CATEGORY_LABELS: Record<GoalCategory, string> = {
  emergency_fund: 'Emergency Fund',
  laptop: 'New Laptop / Tech',
  education: 'Education',
  travel: 'Travel',
  personal_savings: 'Personal Savings',
  other: 'Other'
};

export function GoalsPage() {
  const pushToast = useToastStore((s) => s.push);
  const [goals, setGoals] = useState<FinancialGoal[]>([]);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<GoalCategory>('emergency_fund');
  const [targetAmount, setTargetAmount] = useState('');
  const [savedAmount, setSavedAmount] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [saving, setSaving] = useState(false);

  const [contributeTarget, setContributeTarget] = useState<FinancialGoal | null>(null);
  const [contribAmount, setContribAmount] = useState('');
  const [contribNote, setContribNote] = useState('');

  const loadGoals = useCallback(async () => {
    setLoading(true);
    try {
      const list = await goalApi.list();
      setGoals(list);
    } catch (err) {
      pushToast({
        title: 'Failed to load goals',
        description: getErrorMessage(err),
        variant: 'error'
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadGoals();
  }, [loadGoals]);

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await goalApi.create({
        title,
        category,
        targetAmount: Number(targetAmount),
        savedAmount: savedAmount ? Number(savedAmount) : 0,
        targetDate: targetDate || null
      });
      setCreateOpen(false);
      setTitle('');
      setTargetAmount('');
      setSavedAmount('');
      setTargetDate('');
      pushToast({ title: 'Financial goal created', variant: 'success' });
      void loadGoals();
    } catch (err) {
      pushToast({
        title: 'Could not create goal',
        description: getErrorMessage(err),
        variant: 'error'
      });
    } finally {
      setSaving(false);
    }
  };

  const handleContribute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contributeTarget) return;
    setSaving(true);
    try {
      await goalApi.contribute(contributeTarget.id, {
        amount: Number(contribAmount),
        note: contribNote
      });
      setContributeTarget(null);
      setContribAmount('');
      setContribNote('');
      pushToast({ title: 'Savings contribution added', variant: 'success' });
      void loadGoals();
    } catch (err) {
      pushToast({
        title: 'Contribution failed',
        description: getErrorMessage(err),
        variant: 'error'
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (goal: FinancialGoal) => {
    if (!window.confirm(`Delete goal "${goal.title}"?`)) return;
    try {
      await goalApi.remove(goal.id);
      pushToast({ title: 'Goal deleted', variant: 'success' });
      void loadGoals();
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
        title="Financial Goals"
        subtitle="Plan milestones like emergency funds, travel, education, or hardware upgrades."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> New Goal
          </Button>
        }
      />

      {loading ? (
        <LoadingSpinner label="Loading savings goals..." />
      ) : goals.length === 0 ? (
        <EmptyState
          icon={<Target className="h-6 w-6" />}
          title="No savings goals yet"
          description="Set a target amount and track every rupee you put toward your milestones."
          action={
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> Create First Goal
            </Button>
          }
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {goals.map((goal) => (
            <Card key={goal.id} className="flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Badge
                      variant={
                        goal.status === 'completed'
                          ? 'success'
                          : goal.status === 'paused'
                            ? 'warning'
                            : 'info'
                      }
                    >
                      {GOAL_CATEGORY_LABELS[goal.category]}
                    </Badge>
                    <h3 className="mt-2 text-base font-bold">{goal.title}</h3>
                    {goal.targetDate && (
                      <p className="text-xs text-slate-500">
                        Target date: {formatDate(goal.targetDate)}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDelete(goal)}
                    aria-label={`Delete ${goal.title}`}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div>
                  <div className="mb-1.5 flex items-baseline justify-between">
                    <span className="text-lg font-extrabold tabular-nums text-brand-600 dark:text-brand-400">
                      {formatINR(goal.savedAmountPaise)}
                    </span>
                    <span className="text-xs font-semibold text-slate-500 tabular-nums">
                      of {formatINR(goal.targetAmountPaise)}
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all ${
                        goal.status === 'completed' ? 'bg-emerald-500' : 'bg-brand-500'
                      }`}
                      style={{ width: `${goal.progressPercent}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex justify-between text-xs text-slate-500">
                    <span>{goal.progressPercent}% funded</span>
                    <span className="tabular-nums">
                      Remaining: {formatINR(goal.remainingPaise)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                <Button
                  size="sm"
                  variant={goal.status === 'completed' ? 'secondary' : 'primary'}
                  className="w-full"
                  onClick={() => {
                    setContributeTarget(goal);
                    setContribAmount('');
                    setContribNote('');
                  }}
                >
                  <PiggyBank className="h-4 w-4" /> Add Savings Contribution
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Financial Goal"
      >
        <form onSubmit={handleCreateGoal} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Goal Title
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Emergency Fund"
              className={inputClassName}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as GoalCategory)}
                className={inputClassName}
              >
                {Object.entries(GOAL_CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Target Date (optional)
              </label>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className={inputClassName}
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Target Amount (₹)
              </label>
              <input
                type="number"
                required
                min="1"
                step="0.01"
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                placeholder="100000"
                className={inputClassName}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Initial Saved (₹)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={savedAmount}
                onChange={(e) => setSavedAmount(e.target.value)}
                placeholder="0"
                className={inputClassName}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setCreateOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Create Goal
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(contributeTarget)}
        onClose={() => setContributeTarget(null)}
        title={`Contribute to ${contributeTarget?.title || ''}`}
      >
        <form onSubmit={handleContribute} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Contribution Amount (₹)
            </label>
            <input
              type="number"
              required
              min="1"
              step="0.01"
              value={contribAmount}
              onChange={(e) => setContribAmount(e.target.value)}
              placeholder="5000"
              className={inputClassName}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Note (optional)
            </label>
            <input
              type="text"
              value={contribNote}
              onChange={(e) => setContribNote(e.target.value)}
              placeholder="Monthly salary allocation"
              className={inputClassName}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setContributeTarget(null)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Record Contribution
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
