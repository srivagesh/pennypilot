import crypto from 'crypto';
import { query } from '../config/db';
import { PaymentMethod, TransactionType } from '../types/domain';
import { ApiError } from '../utils/ApiError';
import { evaluateBudgetAlertsForCategory } from './budget.service';

export function buildTransactionFingerprint(input: {
  userId: string;
  date: Date;
  type: TransactionType;
  amountPaise: number;
  title: string;
}): string {
  const isoDay = input.date.toISOString().slice(0, 10);
  const raw = `${input.userId}|${isoDay}|${input.type}|${input.amountPaise}|${input.title
    .trim()
    .toLowerCase()}`;
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export interface TransactionJoinRow {
  id: string;
  user_id: string;
  type: TransactionType;
  amount_paise: string | number;
  category_id: string;
  title: string;
  description: string;
  payment_method: PaymentMethod;
  date: Date;
  is_recurring: boolean;
  recurring_payment_id: string | null;
  created_at: Date;
  updated_at: Date;
  cat_name: string;
  cat_type: TransactionType;
  cat_icon: string;
  cat_color: string;
}

export function formatTransactionRow(row: TransactionJoinRow) {
  return {
    _id: row.id,
    id: row.id,
    userId: row.user_id,
    type: row.type,
    amountPaise: Number(row.amount_paise),
    categoryId: {
      _id: row.category_id,
      id: row.category_id,
      name: row.cat_name,
      type: row.cat_type,
      icon: row.cat_icon,
      color: row.cat_color
    },
    title: row.title,
    description: row.description,
    paymentMethod: row.payment_method,
    date: row.date,
    isRecurring: row.is_recurring,
    recurringPaymentId: row.recurring_payment_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export interface ListTransactionsFilter {
  search?: string;
  type?: TransactionType;
  categoryId?: string;
  paymentMethod?: PaymentMethod;
  startDate?: Date;
  endDate?: Date;
  minAmount?: number;
  maxAmount?: number;
  sortBy: 'date' | 'amountPaise' | 'title' | 'createdAt';
  sortOrder: 'asc' | 'desc';
  page: number;
  limit: number;
}

const SORT_COLUMN_MAP: Record<ListTransactionsFilter['sortBy'], string> = {
  date: 't.date',
  amountPaise: 't.amount_paise',
  title: 't.title',
  createdAt: 't.created_at'
};

export async function listTransactions(
  userId: string,
  filter: ListTransactionsFilter
) {
  const conditions: string[] = ['t.user_id = $1'];
  const params: unknown[] = [userId];
  let idx = 2;

  if (filter.type) {
    conditions.push(`t.type = $${idx++}`);
    params.push(filter.type);
  }
  if (filter.categoryId) {
    conditions.push(`t.category_id = $${idx++}`);
    params.push(filter.categoryId);
  }
  if (filter.paymentMethod) {
    conditions.push(`t.payment_method = $${idx++}`);
    params.push(filter.paymentMethod);
  }
  if (filter.startDate) {
    conditions.push(`t.date >= $${idx++}`);
    params.push(filter.startDate);
  }
  if (filter.endDate) {
    conditions.push(`t.date <= $${idx++}`);
    params.push(filter.endDate);
  }
  if (filter.minAmount !== undefined) {
    conditions.push(`t.amount_paise >= $${idx++}`);
    params.push(filter.minAmount);
  }
  if (filter.maxAmount !== undefined) {
    conditions.push(`t.amount_paise <= $${idx++}`);
    params.push(filter.maxAmount);
  }
  if (filter.search) {
    conditions.push(`(t.title ILIKE $${idx} OR t.description ILIKE $${idx})`);
    params.push(`%${filter.search}%`);
    idx += 1;
  }

  const whereClause = conditions.join(' AND ');
  const sortCol = SORT_COLUMN_MAP[filter.sortBy] || 't.date';
  const sortDir = filter.sortOrder === 'asc' ? 'ASC' : 'DESC';
  const offset = (filter.page - 1) * filter.limit;

  const [rowsRes, countRes] = await Promise.all([
    query<TransactionJoinRow>(
      `SELECT t.*, c.name AS cat_name, c.type AS cat_type, c.icon AS cat_icon, c.color AS cat_color
       FROM pennypilot.transactions t
       JOIN pennypilot.categories c ON c.id = t.category_id
       WHERE ${whereClause}
       ORDER BY ${sortCol} ${sortDir}, t.created_at DESC
       LIMIT $${idx} OFFSET $${idx + 1}`,
      [...params, filter.limit, offset]
    ),
    query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM pennypilot.transactions t WHERE ${whereClause}`,
      params
    )
  ]);

  const total = Number(countRes.rows[0]?.count || '0');

  return {
    items: rowsRes.rows.map(formatTransactionRow),
    meta: {
      page: filter.page,
      limit: filter.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / filter.limit))
    }
  };
}

export async function getTransactionById(userId: string, transactionId: string) {
  const res = await query<TransactionJoinRow>(
    `SELECT t.*, c.name AS cat_name, c.type AS cat_type, c.icon AS cat_icon, c.color AS cat_color
     FROM pennypilot.transactions t
     JOIN pennypilot.categories c ON c.id = t.category_id
     WHERE t.id = $1 AND t.user_id = $2`,
    [transactionId, userId]
  );
  if (!res.rows[0]) {
    throw new ApiError(404, 'Transaction not found', 'TRANSACTION_NOT_FOUND');
  }
  return formatTransactionRow(res.rows[0]);
}

export async function createTransaction(
  userId: string,
  input: {
    type: TransactionType;
    amount: number;
    categoryId: string;
    title: string;
    description?: string;
    paymentMethod: PaymentMethod;
    date: Date;
    isRecurring?: boolean;
  }
) {
  const catRes = await query<{ id: string; name: string; type: TransactionType }>(
    `SELECT id, name, type FROM pennypilot.categories WHERE id = $1 AND user_id = $2`,
    [input.categoryId, userId]
  );
  const category = catRes.rows[0];
  if (!category) {
    throw new ApiError(404, 'Category not found', 'CATEGORY_NOT_FOUND');
  }
  if (category.type !== input.type) {
    throw new ApiError(
      400,
      `Category "${category.name}" belongs to ${category.type}, not ${input.type}`,
      'CATEGORY_TYPE_MISMATCH'
    );
  }

  const txId = crypto.randomUUID();
  const dedupFingerprint = buildTransactionFingerprint({
    userId,
    date: input.date,
    type: input.type,
    amountPaise: input.amount,
    title: input.title
  });

  await query(
    `INSERT INTO pennypilot.transactions
       (id, user_id, type, amount_paise, category_id, title, description, payment_method, date, is_recurring, dedup_fingerprint)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [
      txId,
      userId,
      input.type,
      input.amount,
      category.id,
      input.title.trim(),
      input.description ?? '',
      input.paymentMethod,
      input.date,
      input.isRecurring ?? false,
      dedupFingerprint
    ]
  );

  if (input.type === 'expense') {
    await evaluateBudgetAlertsForCategory(
      userId,
      category.id,
      input.date.getUTCFullYear(),
      input.date.getUTCMonth() + 1
    );
  }

  return getTransactionById(userId, txId);
}

export async function updateTransaction(
  userId: string,
  transactionId: string,
  updates: {
    type?: TransactionType;
    amount?: number;
    categoryId?: string;
    title?: string;
    description?: string;
    paymentMethod?: PaymentMethod;
    date?: Date;
    isRecurring?: boolean;
  }
) {
  const curRes = await query<{
    id: string;
    type: TransactionType;
    amount_paise: string | number;
    category_id: string;
    title: string;
    description: string;
    payment_method: PaymentMethod;
    date: Date;
    is_recurring: boolean;
  }>(
    `SELECT id, type, amount_paise, category_id, title, description, payment_method, date, is_recurring
     FROM pennypilot.transactions WHERE id = $1 AND user_id = $2`,
    [transactionId, userId]
  );
  const current = curRes.rows[0];
  if (!current) {
    throw new ApiError(404, 'Transaction not found', 'TRANSACTION_NOT_FOUND');
  }

  const nextType = updates.type ?? current.type;
  const nextCategoryId = updates.categoryId ?? current.category_id;

  const catRes = await query<{ id: string; name: string; type: TransactionType }>(
    `SELECT id, name, type FROM pennypilot.categories WHERE id = $1 AND user_id = $2`,
    [nextCategoryId, userId]
  );
  const category = catRes.rows[0];
  if (!category) {
    throw new ApiError(404, 'Category not found', 'CATEGORY_NOT_FOUND');
  }
  if (category.type !== nextType) {
    throw new ApiError(
      400,
      `Category "${category.name}" belongs to ${category.type}, not ${nextType}`,
      'CATEGORY_TYPE_MISMATCH'
    );
  }

  const nextAmount = updates.amount ?? Number(current.amount_paise);
  const nextTitle = updates.title !== undefined ? updates.title.trim() : current.title;
  const nextDate = updates.date ?? new Date(current.date);

  const dedupFingerprint = buildTransactionFingerprint({
    userId,
    date: nextDate,
    type: nextType,
    amountPaise: nextAmount,
    title: nextTitle
  });

  await query(
    `UPDATE pennypilot.transactions
     SET type = $1, amount_paise = $2, category_id = $3, title = $4,
         description = $5, payment_method = $6, date = $7, is_recurring = $8,
         dedup_fingerprint = $9, updated_at = NOW()
     WHERE id = $10 AND user_id = $11`,
    [
      nextType,
      nextAmount,
      category.id,
      nextTitle,
      updates.description ?? current.description,
      updates.paymentMethod ?? current.payment_method,
      nextDate,
      updates.isRecurring ?? current.is_recurring,
      dedupFingerprint,
      transactionId,
      userId
    ]
  );

  if (nextType === 'expense') {
    await evaluateBudgetAlertsForCategory(
      userId,
      category.id,
      nextDate.getUTCFullYear(),
      nextDate.getUTCMonth() + 1
    );
  }

  return getTransactionById(userId, transactionId);
}

export async function deleteTransaction(
  userId: string,
  transactionId: string
): Promise<void> {
  const res = await query(
    `DELETE FROM pennypilot.transactions WHERE id = $1 AND user_id = $2`,
    [transactionId, userId]
  );
  if ((res.rowCount ?? 0) === 0) {
    throw new ApiError(404, 'Transaction not found', 'TRANSACTION_NOT_FOUND');
  }
}
