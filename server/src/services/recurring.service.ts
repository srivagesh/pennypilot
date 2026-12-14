import crypto from 'crypto';
import { query, withTransaction } from '../config/db';
import { PaymentMethod, RecurringKind, TransactionType } from '../types/domain';
import { ApiError } from '../utils/ApiError';
import {
  advanceDateByFrequency,
  RecurringFrequency,
  startOfUtcDay
} from '../utils/date';
import { formatINR } from '../utils/money';
import { evaluateBudgetAlertsForCategory } from './budget.service';
import { createDeduplicatedNotification } from './notification.service';
import {
  buildTransactionFingerprint,
  formatTransactionRow,
  TransactionJoinRow
} from './transaction.service';

export interface RecurringJoinRow {
  id: string;
  user_id: string;
  title: string;
  kind: RecurringKind;
  type: TransactionType;
  amount_paise: string | number;
  category_id: string;
  payment_method: PaymentMethod;
  frequency: RecurringFrequency;
  start_date: Date;
  next_due_date: Date;
  last_paid_date: Date | null;
  reminder_days_before: number;
  is_active: boolean;
  notes: string;
  created_at: Date;
  updated_at: Date;
  cat_name: string;
  cat_type: TransactionType;
  cat_icon: string;
  cat_color: string;
}

export function formatRecurringResponse(row: RecurringJoinRow) {
  const today = startOfUtcDay(new Date()).getTime();
  const nextDue = new Date(row.next_due_date);
  const due = startOfUtcDay(nextDue).getTime();
  const daysUntilDue = Math.round((due - today) / (1000 * 60 * 60 * 24));

  let dueStatus: 'overdue' | 'due_soon' | 'upcoming' | 'paused' = 'upcoming';
  if (!row.is_active) {
    dueStatus = 'paused';
  } else if (daysUntilDue < 0) {
    dueStatus = 'overdue';
  } else if (daysUntilDue <= row.reminder_days_before) {
    dueStatus = 'due_soon';
  }

  return {
    id: row.id,
    title: row.title,
    kind: row.kind,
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
    paymentMethod: row.payment_method,
    frequency: row.frequency,
    startDate: row.start_date,
    nextDueDate: row.next_due_date,
    lastPaidDate: row.last_paid_date,
    reminderDaysBefore: row.reminder_days_before,
    isActive: row.is_active,
    notes: row.notes,
    daysUntilDue,
    dueStatus,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export async function syncRecurringDueNotifications(userId: string): Promise<void> {
  const res = await query<{
    id: string;
    title: string;
    kind: RecurringKind;
    amount_paise: string | number;
    next_due_date: Date;
    reminder_days_before: number;
  }>(
    `SELECT id, title, kind, amount_paise, next_due_date, reminder_days_before
     FROM pennypilot.recurring_payments
     WHERE user_id = $1 AND is_active = true`,
    [userId]
  );

  const today = startOfUtcDay(new Date()).getTime();
  for (const item of res.rows) {
    const dueDate = new Date(item.next_due_date);
    const due = startOfUtcDay(dueDate).getTime();
    const daysUntilDue = Math.round((due - today) / (1000 * 60 * 60 * 24));

    if (daysUntilDue <= item.reminder_days_before) {
      const dueStr = dueDate.toISOString().slice(0, 10);
      const timingLabel =
        daysUntilDue < 0
          ? `was due ${Math.abs(daysUntilDue)} day(s) ago`
          : daysUntilDue === 0
            ? 'is due today'
            : `is due in ${daysUntilDue} day(s)`;

      await createDeduplicatedNotification({
        userId,
        type: 'recurring_due',
        title: `Upcoming ${item.kind}: ${item.title}`,
        message: `${item.title} (${formatINR(Number(item.amount_paise))}) ${timingLabel} on ${dueStr}.`,
        relatedEntityId: item.id,
        dedupKey: `recurring_due:${item.id}:${dueStr}`
      });
    }
  }
}

async function getRecurringById(userId: string, recurringId: string) {
  const res = await query<RecurringJoinRow>(
    `SELECT r.*, c.name AS cat_name, c.type AS cat_type, c.icon AS cat_icon, c.color AS cat_color
     FROM pennypilot.recurring_payments r
     JOIN pennypilot.categories c ON c.id = r.category_id
     WHERE r.id = $1 AND r.user_id = $2`,
    [recurringId, userId]
  );
  if (!res.rows[0]) {
    throw new ApiError(404, 'Recurring payment not found', 'RECURRING_NOT_FOUND');
  }
  return res.rows[0];
}

export async function listRecurringPayments(userId: string) {
  await syncRecurringDueNotifications(userId);
  const res = await query<RecurringJoinRow>(
    `SELECT r.*, c.name AS cat_name, c.type AS cat_type, c.icon AS cat_icon, c.color AS cat_color
     FROM pennypilot.recurring_payments r
     JOIN pennypilot.categories c ON c.id = r.category_id
     WHERE r.user_id = $1
     ORDER BY r.is_active DESC, r.next_due_date ASC`,
    [userId]
  );
  return res.rows.map(formatRecurringResponse);
}

export async function createRecurringPayment(
  userId: string,
  input: {
    title: string;
    kind: RecurringKind;
    type: TransactionType;
    amount: number;
    categoryId: string;
    paymentMethod: PaymentMethod;
    frequency: RecurringFrequency;
    startDate: Date;
    nextDueDate?: Date;
    reminderDaysBefore: number;
    notes?: string;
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

  const id = crypto.randomUUID();
  await query(
    `INSERT INTO pennypilot.recurring_payments
       (id, user_id, title, kind, type, amount_paise, category_id, payment_method, frequency, start_date, next_due_date, reminder_days_before, notes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
    [
      id,
      userId,
      input.title.trim(),
      input.kind,
      input.type,
      input.amount,
      category.id,
      input.paymentMethod,
      input.frequency,
      input.startDate,
      input.nextDueDate ?? input.startDate,
      input.reminderDaysBefore,
      input.notes ?? ''
    ]
  );

  const row = await getRecurringById(userId, id);
  return formatRecurringResponse(row);
}

export async function updateRecurringPayment(
  userId: string,
  recurringId: string,
  updates: {
    title?: string;
    kind?: RecurringKind;
    type?: TransactionType;
    amount?: number;
    categoryId?: string;
    paymentMethod?: PaymentMethod;
    frequency?: RecurringFrequency;
    nextDueDate?: Date;
    reminderDaysBefore?: number;
    isActive?: boolean;
    notes?: string;
  }
) {
  const current = await getRecurringById(userId, recurringId);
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

  await query(
    `UPDATE pennypilot.recurring_payments
     SET title = $1, kind = $2, type = $3, amount_paise = $4, category_id = $5,
         payment_method = $6, frequency = $7, next_due_date = $8,
         reminder_days_before = $9, is_active = $10, notes = $11, updated_at = NOW()
     WHERE id = $12 AND user_id = $13`,
    [
      updates.title !== undefined ? updates.title.trim() : current.title,
      updates.kind ?? current.kind,
      nextType,
      updates.amount ?? Number(current.amount_paise),
      category.id,
      updates.paymentMethod ?? current.payment_method,
      updates.frequency ?? current.frequency,
      updates.nextDueDate ?? current.next_due_date,
      updates.reminderDaysBefore ?? current.reminder_days_before,
      updates.isActive ?? current.is_active,
      updates.notes ?? current.notes,
      recurringId,
      userId
    ]
  );

  const row = await getRecurringById(userId, recurringId);
  return formatRecurringResponse(row);
}

export async function recordRecurringPayment(
  userId: string,
  recurringId: string,
  input: { paidDate?: Date; amount?: number; note?: string }
) {
  const current = await getRecurringById(userId, recurringId);
  const paidDate = input.paidDate ?? new Date();
  const amountPaise = input.amount ?? Number(current.amount_paise);
  const txId = crypto.randomUUID();
  const nextDue = advanceDateByFrequency(
    new Date(current.next_due_date),
    current.frequency
  );

  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO pennypilot.transactions
         (id, user_id, type, amount_paise, category_id, title, description, payment_method, date, is_recurring, recurring_payment_id, dedup_fingerprint)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, true, $10, $11)`,
      [
        txId,
        userId,
        current.type,
        amountPaise,
        current.category_id,
        current.title,
        input.note ?? `Recurring ${current.kind} (${current.frequency}) payment`,
        current.payment_method,
        paidDate,
        current.id,
        buildTransactionFingerprint({
          userId,
          date: paidDate,
          type: current.type,
          amountPaise,
          title: current.title
        })
      ]
    );

    await client.query(
      `UPDATE pennypilot.recurring_payments
       SET last_paid_date = $1, next_due_date = $2, updated_at = NOW()
       WHERE id = $3 AND user_id = $4`,
      [paidDate, nextDue, recurringId, userId]
    );
  });

  if (current.type === 'expense') {
    await evaluateBudgetAlertsForCategory(
      userId,
      current.category_id,
      paidDate.getUTCFullYear(),
      paidDate.getUTCMonth() + 1
    );
  }

  const [updatedRecurring, txRes] = await Promise.all([
    getRecurringById(userId, recurringId),
    query<TransactionJoinRow>(
      `SELECT t.*, c.name AS cat_name, c.type AS cat_type, c.icon AS cat_icon, c.color AS cat_color
       FROM pennypilot.transactions t
       JOIN pennypilot.categories c ON c.id = t.category_id
       WHERE t.id = $1 AND t.user_id = $2`,
      [txId, userId]
    )
  ]);

  return {
    recurring: formatRecurringResponse(updatedRecurring),
    transaction: formatTransactionRow(txRes.rows[0])
  };
}

export async function getRecurringHistory(userId: string, recurringId: string) {
  await getRecurringById(userId, recurringId);
  const res = await query<TransactionJoinRow>(
    `SELECT t.*, c.name AS cat_name, c.type AS cat_type, c.icon AS cat_icon, c.color AS cat_color
     FROM pennypilot.transactions t
     JOIN pennypilot.categories c ON c.id = t.category_id
     WHERE t.user_id = $1 AND t.recurring_payment_id = $2
     ORDER BY t.date DESC`,
    [userId, recurringId]
  );
  return res.rows.map(formatTransactionRow);
}

export async function deleteRecurringPayment(
  userId: string,
  recurringId: string
): Promise<void> {
  const res = await query(
    `DELETE FROM pennypilot.recurring_payments WHERE id = $1 AND user_id = $2`,
    [recurringId, userId]
  );
  if ((res.rowCount ?? 0) === 0) {
    throw new ApiError(404, 'Recurring payment not found', 'RECURRING_NOT_FOUND');
  }
}
