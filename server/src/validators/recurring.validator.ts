import { z } from 'zod';
import {
  idParamSchema,
  objectIdSchema,
  positiveRupeesToPaiseSchema
} from './common.validator';
import { paymentMethodEnum, transactionTypeEnum } from './transaction.validator';

export const recurringKindEnum = z.enum([
  'rent',
  'subscription',
  'bill',
  'emi',
  'income',
  'other'
]);

export const frequencyEnum = z.enum(['weekly', 'monthly', 'quarterly', 'yearly']);

export const createRecurringSchema = z.object({
  body: z.object({
    title: z.string().trim().min(1, 'Title is required').max(120),
    kind: recurringKindEnum.default('subscription'),
    type: transactionTypeEnum.default('expense'),
    amount: positiveRupeesToPaiseSchema,
    categoryId: objectIdSchema,
    paymentMethod: paymentMethodEnum,
    frequency: frequencyEnum,
    startDate: z.coerce.date(),
    nextDueDate: z.coerce.date().optional(),
    reminderDaysBefore: z.coerce.number().int().min(0).max(30).default(3),
    notes: z.string().trim().max(300).optional().default('')
  })
});

export const updateRecurringSchema = z.object({
  params: idParamSchema,
  body: z.object({
    title: z.string().trim().min(1).max(120).optional(),
    kind: recurringKindEnum.optional(),
    type: transactionTypeEnum.optional(),
    amount: positiveRupeesToPaiseSchema.optional(),
    categoryId: objectIdSchema.optional(),
    paymentMethod: paymentMethodEnum.optional(),
    frequency: frequencyEnum.optional(),
    nextDueDate: z.coerce.date().optional(),
    reminderDaysBefore: z.coerce.number().int().min(0).max(30).optional(),
    isActive: z.boolean().optional(),
    notes: z.string().trim().max(300).optional()
  })
});

export const recordPaymentSchema = z.object({
  params: idParamSchema,
  body: z
    .object({
      paidDate: z.coerce.date().optional(),
      amount: positiveRupeesToPaiseSchema.optional(),
      note: z.string().trim().max(300).optional()
    })
    .optional()
    .default({})
});
