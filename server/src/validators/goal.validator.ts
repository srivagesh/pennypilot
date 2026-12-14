import { z } from 'zod';
import {
  idParamSchema,
  nonNegativeRupeesToPaiseSchema,
  positiveRupeesToPaiseSchema
} from './common.validator';

export const goalCategoryEnum = z.enum([
  'emergency_fund',
  'laptop',
  'education',
  'travel',
  'personal_savings',
  'other'
]);

export const createGoalSchema = z.object({
  body: z.object({
    title: z.string().trim().min(2, 'Goal title is required').max(100),
    category: goalCategoryEnum.default('personal_savings'),
    targetAmount: positiveRupeesToPaiseSchema,
    savedAmount: nonNegativeRupeesToPaiseSchema.optional().default(0),
    targetDate: z.coerce.date().nullable().optional()
  })
});

export const updateGoalSchema = z.object({
  params: idParamSchema,
  body: z.object({
    title: z.string().trim().min(2).max(100).optional(),
    category: goalCategoryEnum.optional(),
    targetAmount: positiveRupeesToPaiseSchema.optional(),
    targetDate: z.coerce.date().nullable().optional(),
    status: z.enum(['active', 'completed', 'paused']).optional()
  })
});

export const contributeGoalSchema = z.object({
  params: idParamSchema,
  body: z.object({
    amount: positiveRupeesToPaiseSchema,
    note: z.string().trim().max(200).optional().default(''),
    date: z.coerce.date().optional()
  })
});
