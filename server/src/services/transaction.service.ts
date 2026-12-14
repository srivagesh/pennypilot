import crypto from 'crypto';
import mongoose from 'mongoose';
import { Category } from '../models/Category';
import { PaymentMethod, Transaction, TransactionType } from '../models/Transaction';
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

export async function listTransactions(
  userId: mongoose.Types.ObjectId,
  filter: ListTransactionsFilter
) {
  const query: Record<string, unknown> = { userId };

  if (filter.type) query.type = filter.type;
  if (filter.categoryId) query.categoryId = new mongoose.Types.ObjectId(filter.categoryId);
  if (filter.paymentMethod) query.paymentMethod = filter.paymentMethod;

  if (filter.startDate || filter.endDate) {
    const dateRange: Record<string, Date> = {};
    if (filter.startDate) dateRange.$gte = filter.startDate;
    if (filter.endDate) dateRange.$lte = filter.endDate;
    query.date = dateRange;
  }

  if (filter.minAmount !== undefined || filter.maxAmount !== undefined) {
    const amountRange: Record<string, number> = {};
    if (filter.minAmount !== undefined) amountRange.$gte = filter.minAmount;
    if (filter.maxAmount !== undefined) amountRange.$lte = filter.maxAmount;
    query.amountPaise = amountRange;
  }

  if (filter.search) {
    const escaped = filter.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    query.$or = [{ title: regex }, { description: regex }];
  }

  const sortDirection = filter.sortOrder === 'asc' ? 1 : -1;
  const skip = (filter.page - 1) * filter.limit;

  const [items, total] = await Promise.all([
    Transaction.find(query)
      .populate('categoryId', 'name type icon color')
      .sort({ [filter.sortBy]: sortDirection, _id: -1 })
      .skip(skip)
      .limit(filter.limit),
    Transaction.countDocuments(query)
  ]);

  return {
    items,
    meta: {
      page: filter.page,
      limit: filter.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / filter.limit))
    }
  };
}

export async function getTransactionById(
  userId: mongoose.Types.ObjectId,
  transactionId: string
) {
  const tx = await Transaction.findOne({ _id: transactionId, userId }).populate(
    'categoryId',
    'name type icon color'
  );
  if (!tx) {
    throw new ApiError(404, 'Transaction not found', 'TRANSACTION_NOT_FOUND');
  }
  return tx;
}

export async function createTransaction(
  userId: mongoose.Types.ObjectId,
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
  const category = await Category.findOne({
    _id: input.categoryId,
    userId
  });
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

  const dedupFingerprint = buildTransactionFingerprint({
    userId: userId.toString(),
    date: input.date,
    type: input.type,
    amountPaise: input.amount,
    title: input.title
  });

  const tx = await Transaction.create({
    userId,
    type: input.type,
    amountPaise: input.amount,
    categoryId: category._id,
    title: input.title,
    description: input.description ?? '',
    paymentMethod: input.paymentMethod,
    date: input.date,
    isRecurring: input.isRecurring ?? false,
    dedupFingerprint
  });

  if (tx.type === 'expense') {
    await evaluateBudgetAlertsForCategory(
      userId,
      category._id,
      tx.date.getUTCFullYear(),
      tx.date.getUTCMonth() + 1
    );
  }

  return tx.populate('categoryId', 'name type icon color');
}

export async function updateTransaction(
  userId: mongoose.Types.ObjectId,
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
  const tx = await Transaction.findOne({ _id: transactionId, userId });
  if (!tx) {
    throw new ApiError(404, 'Transaction not found', 'TRANSACTION_NOT_FOUND');
  }

  const nextType = updates.type ?? tx.type;
  const nextCategoryId = updates.categoryId ?? tx.categoryId.toString();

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

  tx.type = nextType;
  tx.categoryId = category._id;
  if (updates.amount !== undefined) tx.amountPaise = updates.amount;
  if (updates.title !== undefined) tx.title = updates.title;
  if (updates.description !== undefined) tx.description = updates.description;
  if (updates.paymentMethod !== undefined) tx.paymentMethod = updates.paymentMethod;
  if (updates.date !== undefined) tx.date = updates.date;
  if (updates.isRecurring !== undefined) tx.isRecurring = updates.isRecurring;

  tx.dedupFingerprint = buildTransactionFingerprint({
    userId: userId.toString(),
    date: tx.date,
    type: tx.type,
    amountPaise: tx.amountPaise,
    title: tx.title
  });

  await tx.save();

  if (tx.type === 'expense') {
    await evaluateBudgetAlertsForCategory(
      userId,
      category._id,
      tx.date.getUTCFullYear(),
      tx.date.getUTCMonth() + 1
    );
  }

  return tx.populate('categoryId', 'name type icon color');
}

export async function deleteTransaction(
  userId: mongoose.Types.ObjectId,
  transactionId: string
): Promise<void> {
  const tx = await Transaction.findOneAndDelete({ _id: transactionId, userId });
  if (!tx) {
    throw new ApiError(404, 'Transaction not found', 'TRANSACTION_NOT_FOUND');
  }
}
