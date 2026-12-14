import { z } from 'zod';
import {
  idParamSchema,
  monthYearQuerySchema,
  objectIdSchema,
  positiveRupeesToPaiseSchema
} from './common.validator';

export const createBudgetSchema = z.object({
  body: z.object({
    categoryId: objectIdSchema,
    month: z.coerce.number().int().min(1).max(12),
    year: z.coerce.number().int().min(2000).max(2100),
    limit: positiveRupeesToPaiseSchema,
    alertThresholdPercent: z.coerce.number().int().min(1).max(100).default(80)
  })
});

export const updateBudgetSchema = z.object({
  params: idParamSchema,
  body: z.object({
    limit: positiveRupeesToPaiseSchema.optional(),
    alertThresholdPercent: z.coerce.number().int().min(1).max(100).optional()
  })
});

export const listBudgetsSchema = z.object({
  query: monthYearQuerySchema
});
