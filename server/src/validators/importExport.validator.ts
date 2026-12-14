import { z } from 'zod';
import { positiveRupeesToPaiseSchema } from './common.validator';
import { paymentMethodEnum, transactionTypeEnum } from './transaction.validator';

export const commitCsvRowSchema = z.object({
  date: z.coerce.date(),
  type: transactionTypeEnum,
  amount: positiveRupeesToPaiseSchema,
  categoryName: z.string().trim().min(1).max(40),
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional().default(''),
  paymentMethod: paymentMethodEnum
});

export const commitCsvImportSchema = z.object({
  body: z.object({
    rows: z.array(commitCsvRowSchema).min(1, 'At least one row is required').max(500),
    skipDuplicates: z.boolean().default(true)
  })
});

export const exportQuerySchema = z.object({
  query: z.object({
    startDate: z.coerce.date().optional(),
    endDate: z.coerce.date().optional(),
    type: transactionTypeEnum.optional(),
    month: z.coerce.number().int().min(1).max(12).optional(),
    year: z.coerce.number().int().min(2000).max(2100).optional()
  })
});
