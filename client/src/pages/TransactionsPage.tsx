import {
  ChevronLeft,
  ChevronRight,
  Edit2,
  Filter,
  Plus,
  Search,
  Trash2
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getErrorMessage } from '../api/client';
import { categoryApi, transactionApi } from '../api/endpoints';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  LoadingSpinner,
  PageHeader,
  inputClassName
} from '../components/common/UiPrimitives';
import { useToastStore } from '../store/toastStore';
import {
  Category,
  PaginationMeta,
  PaymentMethod,
  Transaction,
  TransactionType
} from '../types';
import { PAYMENT_METHOD_LABELS, formatDate, formatINR } from '../utils/format';

export function TransactionsPage() {
  const pushToast = useToastStore((s) => s.push);

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({
    page: 1,
    limit: 15,
    total: 0,
    totalPages: 1
  });
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [type, setType] = useState<TransactionType | ''>('');
  const [categoryId, setCategoryId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | ''>('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sortBy, setSortBy] = useState<'date' | 'amountPaise' | 'title'>('date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const fetchTransactions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await transactionApi.list({
        search: search || undefined,
        type,
        categoryId: categoryId || undefined,
        paymentMethod,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        sortBy,
        sortOrder,
        page,
        limit: 15
      });
      setTransactions(res.items);
      setMeta(res.meta);
    } catch (err) {
      pushToast({
        title: 'Failed to load transactions',
        description: getErrorMessage(err),
        variant: 'error'
      });
    } finally {
      setLoading(false);
    }
  }, [
    search,
    type,
    categoryId,
    paymentMethod,
    startDate,
    endDate,
    sortBy,
    sortOrder,
    page,
    pushToast
  ]);

  useEffect(() => {
    void categoryApi.list().then(setCategories).catch(() => {});
  }, []);

  useEffect(() => {
    void fetchTransactions();
  }, [fetchTransactions]);

  const handleDelete = async (id: string, title: string) => {
    if (!window.confirm(`Delete transaction "${title}"?`)) return;
    try {
      await transactionApi.remove(id);
      pushToast({ title: 'Transaction deleted', variant: 'success' });
      void fetchTransactions();
    } catch (err) {
      pushToast({
        title: 'Delete failed',
        description: getErrorMessage(err),
        variant: 'error'
      });
    }
  };

  const resetFilters = () => {
    setSearch('');
    setType('');
    setCategoryId('');
    setPaymentMethod('');
    setStartDate('');
    setEndDate('');
    setSortBy('date');
    setSortOrder('desc');
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Transactions"
        subtitle="Search, filter, sort, and manage every income and expense entry."
        actions={
          <Link
            to="/transactions/new"
            className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700"
          >
            <Plus className="h-4 w-4" />
            Add Transaction
          </Link>
        }
      />

      <Card>
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
            <Filter className="h-4 w-4 text-brand-600" />
            Filters &amp; Sorting
          </div>
          <button
            type="button"
            onClick={resetFilters}
            className="text-xs font-semibold text-brand-600 hover:underline"
          >
            Reset all
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search title or notes..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className={`${inputClassName} pl-9`}
            />
          </div>

          <select
            value={type}
            onChange={(e) => {
              setType(e.target.value as TransactionType | '');
              setPage(1);
            }}
            className={inputClassName}
          >
            <option value="">All Types</option>
            <option value="expense">Expense</option>
            <option value="income">Income</option>
          </select>

          <select
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setPage(1);
            }}
            className={inputClassName}
          >
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat._id} value={cat._id}>
                {cat.name} ({cat.type})
              </option>
            ))}
          </select>

          <select
            value={paymentMethod}
            onChange={(e) => {
              setPaymentMethod(e.target.value as PaymentMethod | '');
              setPage(1);
            }}
            className={inputClassName}
          >
            <option value="">All Payment Methods</option>
            <option value="upi">UPI</option>
            <option value="card">Card</option>
            <option value="bank_transfer">Bank Transfer</option>
            <option value="cash">Cash</option>
          </select>

          <input
            type="date"
            aria-label="Start date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setPage(1);
            }}
            className={inputClassName}
          />

          <input
            type="date"
            aria-label="End date"
            value={endDate}
            onChange={(e) => {
              setEndDate(e.target.value);
              setPage(1);
            }}
            className={inputClassName}
          />

          <select
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as 'date' | 'amountPaise' | 'title')
            }
            className={inputClassName}
          >
            <option value="date">Sort by Date</option>
            <option value="amountPaise">Sort by Amount</option>
            <option value="title">Sort by Title</option>
          </select>

          <select
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as 'asc' | 'desc')}
            className={inputClassName}
          >
            <option value="desc">Descending</option>
            <option value="asc">Ascending</option>
          </select>
        </div>
      </Card>

      <Card className="overflow-hidden p-0">
        {loading ? (
          <LoadingSpinner label="Loading transactions..." />
        ) : transactions.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Search className="h-6 w-6" />}
              title="No matching transactions"
              description="Try clearing some filters or add a new transaction."
              action={
                <Link
                  to="/transactions/new"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white"
                >
                  <Plus className="h-4 w-4" /> Add Transaction
                </Link>
              }
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slatebg-850 dark:text-slate-400">
                  <tr>
                    <th className="px-5 py-3.5">Date</th>
                    <th className="px-5 py-3.5">Transaction</th>
                    <th className="px-5 py-3.5">Category</th>
                    <th className="px-5 py-3.5">Method</th>
                    <th className="px-5 py-3.5 text-right">Amount</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {transactions.map((tx) => {
                    const cat = tx.categoryId as Category;
                    return (
                      <tr
                        key={tx._id}
                        className="transition hover:bg-slate-50/70 dark:hover:bg-slatebg-850/60"
                      >
                        <td className="whitespace-nowrap px-5 py-3.5 text-slate-500 dark:text-slate-400">
                          {formatDate(tx.date)}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {tx.title}
                            </span>
                            {tx.isRecurring && <Badge variant="info">Recurring</Badge>}
                          </div>
                          {tx.description && (
                            <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">
                              {tx.description}
                            </p>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5">
                          <span className="inline-flex items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: cat?.color || '#64748b' }}
                            />
                            <span>{cat?.name || 'Uncategorized'}</span>
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5 text-slate-600 dark:text-slate-300">
                          {PAYMENT_METHOD_LABELS[tx.paymentMethod]}
                        </td>
                        <td
                          className={`whitespace-nowrap px-5 py-3.5 text-right font-bold tabular-nums ${
                            tx.type === 'income'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {tx.type === 'income' ? '+' : '-'}
                          {formatINR(tx.amountPaise)}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Link
                              to={`/transactions/${tx._id}/edit`}
                              aria-label={`Edit ${tx.title}`}
                              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
                            >
                              <Edit2 className="h-4 w-4" />
                            </Link>
                            <button
                              type="button"
                              onClick={() => void handleDelete(tx._id, tx.title)}
                              aria-label={`Delete ${tx.title}`}
                              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 text-xs text-slate-500 dark:border-slate-800">
              <span>
                Showing page {meta.page} of {meta.totalPages} ({meta.total} total)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={meta.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-4 w-4" /> Prev
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={meta.page >= meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
