import { z } from 'zod';
import {
  idParamSchema,
  nonNegativeRupeesToPaiseSchema,
  objectIdSchema,
  positiveRupeesToPaiseSchema
} from './common.validator';

export const paymentMethodEnum = z.enum(['cash', 'upi', 'card', 'bank_transfer']);
export const transactionTypeEnum = z.enum(['income', 'expense']);

export const createTransactionSchema = z.object({
  body: z.object({
    type: transactionTypeEnum,
    amount: positiveRupeesToPaiseSchema,
    categoryId: objectIdSchema,
    title: z.string().trim().min(1, 'Title is required').max(120),
    description: z.string().trim().max(500).optional().default(''),
    paymentMethod: paymentMethodEnum,
    date: z.coerce.date(),
    isRecurring: z.boolean().optional().default(false)
  })
});

export const updateTransactionSchema = z.object({
  params: idParamSchema,
  body: z.object({
    type: transactionTypeEnum.optional(),
    amount: positiveRupeesToPaiseSchema.optional(),
    categoryId: objectIdSchema.optional(),
    title: z.string().trim().min(1).max(120).optional(),
    description: z.string().trim().max(500).optional(),
    paymentMethod: paymentMethodEnum.optional(),
    date: z.coerce.date().optional(),
    isRecurring: z.boolean().optional()
  })
});

export const listTransactionsSchema = z.object({
  query: z.object({
    search: z.string().trim().max(100).optional(),
    type: transactionTypeEnum.optional(),
    categoryId: objectIdSchema.optional(),
    paymentMethod: paymentMethodEnum.optional(),
    startDate: z.coerce.date().optional(),
    endDate: z.coerce.date().optional(),
    minAmount: nonNegativeRupeesToPaiseSchema.optional(),
    maxAmount: nonNegativeRupeesToPaiseSchema.optional(),
    sortBy: z.enum(['date', 'amountPaise', 'title', 'createdAt']).default('date'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(15)
  })
});
