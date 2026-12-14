import mongoose from 'mongoose';
import { Category } from '../models/Category';
import {
  IRecurringPayment,
  RecurringKind,
  RecurringPayment
} from '../models/RecurringPayment';
import { PaymentMethod, Transaction, TransactionType } from '../models/Transaction';
import { ApiError } from '../utils/ApiError';
import {
  advanceDateByFrequency,
  RecurringFrequency,
  startOfUtcDay
} from '../utils/date';
import { formatINR } from '../utils/money';
import { evaluateBudgetAlertsForCategory } from './budget.service';
import { createDeduplicatedNotification } from './notification.service';
import { buildTransactionFingerprint } from './transaction.service';

export function formatRecurringResponse(item: IRecurringPayment) {
  const today = startOfUtcDay(new Date()).getTime();
  const due = startOfUtcDay(item.nextDueDate).getTime();
  const daysUntilDue = Math.round((due - today) / (1000 * 60 * 60 * 24));

  let dueStatus: 'overdue' | 'due_soon' | 'upcoming' | 'paused' = 'upcoming';
  if (!item.isActive) {
    dueStatus = 'paused';
  } else if (daysUntilDue < 0) {
    dueStatus = 'overdue';
  } else if (daysUntilDue <= item.reminderDaysBefore) {
    dueStatus = 'due_soon';
  }

  return {
    id: item._id.toString(),
    title: item.title,
    kind: item.kind,
    type: item.type,
    amountPaise: item.amountPaise,
    categoryId: item.categoryId,
    paymentMethod: item.paymentMethod,
    frequency: item.frequency,
    startDate: item.startDate,
    nextDueDate: item.nextDueDate,
    lastPaidDate: item.lastPaidDate,
    reminderDaysBefore: item.reminderDaysBefore,
    isActive: item.isActive,
    notes: item.notes,
    daysUntilDue,
    dueStatus,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt
  };
}

export async function syncRecurringDueNotifications(
  userId: mongoose.Types.ObjectId
): Promise<void> {
  const activeItems = await RecurringPayment.find({ userId, isActive: true });
  const today = startOfUtcDay(new Date()).getTime();

  for (const item of activeItems) {
    const due = startOfUtcDay(item.nextDueDate).getTime();
    const daysUntilDue = Math.round((due - today) / (1000 * 60 * 60 * 24));

    if (daysUntilDue <= item.reminderDaysBefore) {
      const dueStr = item.nextDueDate.toISOString().slice(0, 10);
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
        message: `${item.title} (${formatINR(item.amountPaise)}) ${timingLabel} on ${dueStr}.`,
        relatedEntityId: item._id,
        dedupKey: `recurring_due:${item._id}:${dueStr}`
      });
    }
  }
}

export async function listRecurringPayments(userId: mongoose.Types.ObjectId) {
  await syncRecurringDueNotifications(userId);
  const items = await RecurringPayment.find({ userId })
    .populate('categoryId', 'name type icon color')
    .sort({ isActive: -1, nextDueDate: 1 });
  return items.map(formatRecurringResponse);
}

export async function createRecurringPayment(
  userId: mongoose.Types.ObjectId,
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
  const category = await Category.findOne({ _id: input.categoryId, userId });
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

  const recurring = await RecurringPayment.create({
    userId,
    title: input.title,
    kind: input.kind,
    type: input.type,
    amountPaise: input.amount,
    categoryId: category._id,
    paymentMethod: input.paymentMethod,
    frequency: input.frequency,
    startDate: input.startDate,
    nextDueDate: input.nextDueDate ?? input.startDate,
    reminderDaysBefore: input.reminderDaysBefore,
    notes: input.notes ?? ''
  });

  await recurring.populate('categoryId', 'name type icon color');
  return formatRecurringResponse(recurring);
}

export async function updateRecurringPayment(
  userId: mongoose.Types.ObjectId,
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
  const recurring = await RecurringPayment.findOne({ _id: recurringId, userId });
  if (!recurring) {
    throw new ApiError(404, 'Recurring payment not found', 'RECURRING_NOT_FOUND');
  }

  const nextType = updates.type ?? recurring.type;
  const nextCategoryId = updates.categoryId ?? recurring.categoryId.toString();

  const category = await Category.findOne({ _id: nextCategoryId, userId });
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

  recurring.type = nextType;
  recurring.categoryId = category._id;
  if (updates.title !== undefined) recurring.title = updates.title;
  if (updates.kind !== undefined) recurring.kind = updates.kind;
  if (updates.amount !== undefined) recurring.amountPaise = updates.amount;
  if (updates.paymentMethod !== undefined) recurring.paymentMethod = updates.paymentMethod;
  if (updates.frequency !== undefined) recurring.frequency = updates.frequency;
  if (updates.nextDueDate !== undefined) recurring.nextDueDate = updates.nextDueDate;
  if (updates.reminderDaysBefore !== undefined) {
    recurring.reminderDaysBefore = updates.reminderDaysBefore;
  }
  if (updates.isActive !== undefined) recurring.isActive = updates.isActive;
  if (updates.notes !== undefined) recurring.notes = updates.notes;

  await recurring.save();
  await recurring.populate('categoryId', 'name type icon color');
  return formatRecurringResponse(recurring);
}

export async function recordRecurringPayment(
  userId: mongoose.Types.ObjectId,
  recurringId: string,
  input: { paidDate?: Date; amount?: number; note?: string }
) {
  const recurring = await RecurringPayment.findOne({ _id: recurringId, userId });
  if (!recurring) {
    throw new ApiError(404, 'Recurring payment not found', 'RECURRING_NOT_FOUND');
  }

  const paidDate = input.paidDate ?? new Date();
  const amountPaise = input.amount ?? recurring.amountPaise;

  const transaction = await Transaction.create({
    userId,
    type: recurring.type,
    amountPaise,
    categoryId: recurring.categoryId,
    title: recurring.title,
    description:
      input.note ??
      `Recurring ${recurring.kind} (${recurring.frequency}) payment`,
    paymentMethod: recurring.paymentMethod,
    date: paidDate,
    isRecurring: true,
    recurringPaymentId: recurring._id,
    dedupFingerprint: buildTransactionFingerprint({
      userId: userId.toString(),
      date: paidDate,
      type: recurring.type,
      amountPaise,
      title: recurring.title
    })
  });

  recurring.lastPaidDate = paidDate;
  recurring.nextDueDate = advanceDateByFrequency(
    recurring.nextDueDate,
    recurring.frequency
  );
  await recurring.save();

  if (recurring.type === 'expense') {
    await evaluateBudgetAlertsForCategory(
      userId,
      recurring.categoryId,
      paidDate.getUTCFullYear(),
      paidDate.getUTCMonth() + 1
    );
  }

  await recurring.populate('categoryId', 'name type icon color');
  await transaction.populate('categoryId', 'name type icon color');

  return {
    recurring: formatRecurringResponse(recurring),
    transaction
  };
}

export async function getRecurringHistory(
  userId: mongoose.Types.ObjectId,
  recurringId: string
) {
  const recurring = await RecurringPayment.findOne({ _id: recurringId, userId });
  if (!recurring) {
    throw new ApiError(404, 'Recurring payment not found', 'RECURRING_NOT_FOUND');
  }

  const history = await Transaction.find({
    userId,
    recurringPaymentId: recurring._id
  })
    .populate('categoryId', 'name type icon color')
    .sort({ date: -1 });

  return history;
}

export async function deleteRecurringPayment(
  userId: mongoose.Types.ObjectId,
  recurringId: string
): Promise<void> {
  const recurring = await RecurringPayment.findOneAndDelete({
    _id: recurringId,
    userId
  });
  if (!recurring) {
    throw new ApiError(404, 'Recurring payment not found', 'RECURRING_NOT_FOUND');
  }
}
