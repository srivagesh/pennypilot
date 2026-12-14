import {
  CalendarClock,
  CheckCircle2,
  History,
  Pause,
  Play,
  Plus,
  Trash2
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { getErrorMessage } from '../api/client';
import { categoryApi, recurringApi } from '../api/endpoints';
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
import {
  Category,
  PaymentMethod,
  RecurringFrequency,
  RecurringKind,
  RecurringPayment,
  Transaction,
  TransactionType
} from '../types';
import {
  PAYMENT_METHOD_LABELS,
  formatDate,
  formatINR,
  toInputDate
} from '../utils/format';

export function RecurringPage() {
  const pushToast = useToastStore((s) => s.push);
  const [items, setItems] = useState<RecurringPayment[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<RecurringKind>('subscription');
  const [type, setType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [frequency, setFrequency] = useState<RecurringFrequency>('monthly');
  const [startDate, setStartDate] = useState(toInputDate());
  const [reminderDays, setReminderDays] = useState('3');
  const [saving, setSaving] = useState(false);

  const [historyItem, setHistoryItem] = useState<RecurringPayment | null>(null);
  const [historyRows, setHistoryRows] = useState<Transaction[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [recList, catList] = await Promise.all([
        recurringApi.list(),
        categoryApi.list()
      ]);
      setItems(recList);
      setCategories(catList);
    } catch (err) {
      pushToast({
        title: 'Failed to load recurring payments',
        description: getErrorMessage(err),
        variant: 'error'
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openCreateModal = () => {
    const firstExpense = categories.find((c) => c.type === 'expense');
    setType('expense');
    setCategoryId(firstExpense?._id || '');
    setTitle('');
    setAmount('');
    setStartDate(toInputDate());
    setCreateOpen(true);
  };

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    const match = categories.find((c) => c.type === nextType);
    setCategoryId(match?._id || '');
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await recurringApi.create({
        title,
        kind,
        type,
        amount: Number(amount),
        categoryId,
        paymentMethod,
        frequency,
        startDate,
        reminderDaysBefore: Number(reminderDays)
      });
      setCreateOpen(false);
      pushToast({ title: 'Recurring schedule created', variant: 'success' });
      void loadAll();
    } catch (err) {
      pushToast({
        title: 'Failed to create recurring item',
        description: getErrorMessage(err),
        variant: 'error'
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRecordPayment = async (item: RecurringPayment) => {
    try {
      await recurringApi.recordPayment(item.id);
      pushToast({
        title: `Recorded "${item.title}"`,
        description: 'Ledger transaction created and next due date updated.',
        variant: 'success'
      });
      void loadAll();
    } catch (err) {
      pushToast({
        title: 'Failed to record payment',
        description: getErrorMessage(err),
        variant: 'error'
      });
    }
  };

  const handleToggleActive = async (item: RecurringPayment) => {
    try {
      await recurringApi.update(item.id, { isActive: !item.isActive });
      pushToast({
        title: item.isActive ? 'Schedule paused' : 'Schedule resumed',
        variant: 'info'
      });
      void loadAll();
    } catch (err) {
      pushToast({
        title: 'Update failed',
        description: getErrorMessage(err),
        variant: 'error'
      });
    }
  };

  const handleViewHistory = async (item: RecurringPayment) => {
    setHistoryItem(item);
    setHistoryLoading(true);
    try {
      const rows = await recurringApi.history(item.id);
      setHistoryRows(rows);
    } catch (err) {
      pushToast({
        title: 'Could not load payment history',
        description: getErrorMessage(err),
        variant: 'error'
      });
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleDelete = async (item: RecurringPayment) => {
    if (!window.confirm(`Delete recurring payment "${item.title}"?`)) return;
    try {
      await recurringApi.remove(item.id);
      pushToast({ title: 'Recurring schedule deleted', variant: 'success' });
      void loadAll();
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
        title="Recurring Payments & Subscriptions"
        subtitle="Manage rent, EMIs, utility bills, and subscriptions with due-date reminders."
        actions={
          <Button onClick={openCreateModal}>
            <Plus className="h-4 w-4" /> Add Recurring Schedule
          </Button>
        }
      />

      {loading ? (
        <LoadingSpinner label="Loading recurring schedules..." />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<CalendarClock className="h-6 w-6" />}
          title="No recurring payments yet"
          description="Add rent, EMIs, or monthly subscriptions to track upcoming dues and feed your cashflow forecast."
          action={
            <Button onClick={openCreateModal}>
              <Plus className="h-4 w-4" /> Add Recurring Schedule
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((item) => {
            const cat = item.categoryId as Category;
            return (
              <Card key={item.id} className="flex flex-col justify-between gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant={
                          item.dueStatus === 'overdue'
                            ? 'danger'
                            : item.dueStatus === 'due_soon'
                              ? 'warning'
                              : item.dueStatus === 'paused'
                                ? 'neutral'
                                : 'info'
                        }
                      >
                        {item.dueStatus === 'overdue'
                          ? `Overdue (${Math.abs(item.daysUntilDue)}d)`
                          : item.dueStatus === 'due_soon'
                            ? item.daysUntilDue === 0
                              ? 'Due Today'
                              : `Due in ${item.daysUntilDue}d`
                            : item.dueStatus === 'paused'
                              ? 'Paused'
                              : `In ${item.daysUntilDue}d`}
                      </Badge>
                      <Badge>{item.kind.toUpperCase()}</Badge>
                      <Badge>{item.frequency}</Badge>
                    </div>
                    <h3 className="mt-2 text-base font-bold">{item.title}</h3>
                    <p className="text-xs text-slate-500">
                      {cat?.name || 'Category'} •{' '}
                      {PAYMENT_METHOD_LABELS[item.paymentMethod]} • Next due:{' '}
                      {formatDate(item.nextDueDate)}
                    </p>
                    {item.lastPaidDate && (
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        Last paid: {formatDate(item.lastPaidDate)}
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    <p
                      className={`tabular-nums text-lg font-extrabold ${
                        item.type === 'income'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {item.type === 'income' ? '+' : ''}
                      {formatINR(item.amountPaise)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      onClick={() => void handleRecordPayment(item)}
                      disabled={!item.isActive}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Record Payment
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => void handleViewHistory(item)}
                    >
                      <History className="h-3.5 w-3.5" /> History
                    </Button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleToggleActive(item)}
                      aria-label={item.isActive ? 'Pause schedule' : 'Resume schedule'}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                    >
                      {item.isActive ? (
                        <Pause className="h-4 w-4" />
                      ) : (
                        <Play className="h-4 w-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(item)}
                      aria-label={`Delete ${item.title}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add Recurring Schedule"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Apartment Rent"
                className={inputClassName}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Kind
              </label>
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as RecurringKind)}
                className={inputClassName}
              >
                <option value="rent">Rent</option>
                <option value="subscription">Subscription</option>
                <option value="bill">Bill</option>
                <option value="emi">EMI</option>
                <option value="income">Recurring Income</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Type
              </label>
              <select
                value={type}
                onChange={(e) => handleTypeChange(e.target.value as TransactionType)}
                className={inputClassName}
              >
                <option value="expense">Expense</option>
                <option value="income">Income</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Amount (₹)
              </label>
              <input
                type="number"
                required
                min="1"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className={inputClassName}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Frequency
              </label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as RecurringFrequency)}
                className={inputClassName}
              >
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="yearly">Yearly</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Category
              </label>
              <select
                required
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className={inputClassName}
              >
                {categories
                  .filter((c) => c.type === type)
                  .map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Method
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className={inputClassName}
              >
                <option value="upi">UPI</option>
                <option value="card">Card</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="cash">Cash</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Next Due Date
              </label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className={inputClassName}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Remind Days Before Due Date
            </label>
            <input
              type="number"
              min="0"
              max="30"
              value={reminderDays}
              onChange={(e) => setReminderDays(e.target.value)}
              className={inputClassName}
            />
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
              Save Schedule
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(historyItem)}
        onClose={() => setHistoryItem(null)}
        title={`Payment History — ${historyItem?.title || ''}`}
      >
        {historyLoading ? (
          <LoadingSpinner label="Loading payment history..." />
        ) : historyRows.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">
            No payments recorded for this schedule yet.
          </p>
        ) : (
          <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
            {historyRows.map((row) => (
              <div key={row._id} className="flex items-center justify-between py-2.5 text-sm">
                <div>
                  <p className="font-semibold">{formatDate(row.date)}</p>
                  <p className="text-xs text-slate-500">
                    {PAYMENT_METHOD_LABELS[row.paymentMethod]}
                  </p>
                </div>
                <span className="font-bold tabular-nums">
                  {formatINR(row.amountPaise)}
                </span>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
