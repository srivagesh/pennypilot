import { ArrowLeft, Plus } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getErrorMessage } from '../api/client';
import { categoryApi, transactionApi } from '../api/endpoints';
import {
  Button,
  Card,
  LoadingSpinner,
  Modal,
  PageHeader,
  inputClassName
} from '../components/common/UiPrimitives';
import { useToastStore } from '../store/toastStore';
import { Category, PaymentMethod, TransactionType } from '../types';
import { paiseToRupees, toInputDate } from '../utils/format';

export function TransactionFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const pushToast = useToastStore((s) => s.push);

  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [type, setType] = useState<TransactionType>('expense');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [date, setDate] = useState(toInputDate());
  const [description, setDescription] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);

  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState('#10b981');

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      try {
        const cats = await categoryApi.list();
        setCategories(cats);

        if (id) {
          const tx = await transactionApi.getById(id);
          setType(tx.type);
          setTitle(tx.title);
          setAmount(String(paiseToRupees(tx.amountPaise)));
          const catObj = tx.categoryId as Category;
          setCategoryId(typeof tx.categoryId === 'string' ? tx.categoryId : catObj._id);
          setPaymentMethod(tx.paymentMethod);
          setDate(toInputDate(tx.date));
          setDescription(tx.description || '');
          setIsRecurring(tx.isRecurring);
        } else {
          const firstExpense = cats.find((c) => c.type === 'expense');
          if (firstExpense) setCategoryId(firstExpense._id);
        }
      } catch (err) {
        pushToast({
          title: 'Failed to load form',
          description: getErrorMessage(err),
          variant: 'error'
        });
      } finally {
        setLoading(false);
      }
    };
    void init();
  }, [id, pushToast]);

  const filteredCategories = useMemo(
    () => categories.filter((c) => c.type === type),
    [categories, type]
  );

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    const match = categories.find((c) => c.type === nextType);
    setCategoryId(match ? match._id : '');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        type,
        title,
        amount: Number(amount),
        categoryId,
        paymentMethod,
        date,
        description,
        isRecurring
      };

      if (isEdit && id) {
        await transactionApi.update(id, payload);
        pushToast({ title: 'Transaction updated', variant: 'success' });
      } else {
        await transactionApi.create(payload);
        pushToast({ title: 'Transaction added', variant: 'success' });
      }
      navigate('/transactions');
    } catch (err) {
      pushToast({
        title: 'Could not save transaction',
        description: getErrorMessage(err),
        variant: 'error'
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateQuickCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await categoryApi.create({
        name: newCatName,
        type,
        color: newCatColor
      });
      setCategories((prev) => [...prev, created]);
      setCategoryId(created._id);
      setNewCatName('');
      setCatModalOpen(false);
      pushToast({ title: `Category "${created.name}" created`, variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Category creation failed',
        description: getErrorMessage(err),
        variant: 'error'
      });
    }
  };

  if (loading) {
    return <LoadingSpinner label="Loading transaction editor..." />;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        title={isEdit ? 'Edit Transaction' : 'Add Transaction'}
        subtitle="Record an accurate income or expense entry in INR."
        actions={
          <Link
            to="/transactions"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slatebg-900 dark:text-slate-200"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Ledger
          </Link>
        }
      />

      <Card>
        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="mb-2 block text-xs font-semibold uppercase text-slate-500">
              Transaction Type
            </label>
            <div className="grid grid-cols-2 gap-3">
              {(['expense', 'income'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => handleTypeChange(t)}
                  className={`rounded-xl border px-4 py-2.5 text-sm font-bold capitalize transition ${
                    type === t
                      ? t === 'expense'
                        ? 'border-rose-500 bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                        : 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Grocery run or Monthly salary"
                className={inputClassName}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Amount (₹)
              </label>
              <input
                type="number"
                required
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="450.00"
                className={inputClassName}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-semibold uppercase text-slate-500">
                  Category
                </label>
                <button
                  type="button"
                  onClick={() => setCatModalOpen(true)}
                  className="inline-flex items-center gap-0.5 text-xs font-semibold text-brand-600 hover:underline"
                >
                  <Plus className="h-3 w-3" /> New
                </button>
              </div>
              <select
                required
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className={inputClassName}
              >
                <option value="" disabled>
                  Select category
                </option>
                {filteredCategories.map((cat) => (
                  <option key={cat._id} value={cat._id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Payment Method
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
                Date
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={inputClassName}
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Notes / Description
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional context, merchant details, or reference ID"
              className={inputClassName}
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={isRecurring}
              onChange={(e) => setIsRecurring(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            <span>Mark as recurring transaction (excluded from discretionary burn rate)</span>
          </label>

          <div className="flex justify-end gap-3 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => navigate('/transactions')}
            >
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {isEdit ? 'Save Changes' : 'Add Transaction'}
            </Button>
          </div>
        </form>
      </Card>

      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title={`Create ${type} category`}
      >
        <form onSubmit={handleCreateQuickCategory} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Category Name
            </label>
            <input
              type="text"
              required
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="e.g. Fitness, Pet Care"
              className={inputClassName}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Badge Color
            </label>
            <input
              type="color"
              value={newCatColor}
              onChange={(e) => setNewCatColor(e.target.value)}
              className="h-10 w-20 cursor-pointer rounded-lg border border-slate-300 p-1"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setCatModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit">Create Category</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
