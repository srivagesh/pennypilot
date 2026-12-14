import { z } from 'zod';

export const dashboardQuerySchema = z.object({
  query: z.object({
    month: z.coerce.number().int().min(1).max(12).optional(),
    year: z.coerce.number().int().min(2000).max(2100).optional()
  })
});

export const reportQuerySchema = z.object({
  query: z.object({
    period: z.enum(['weekly', 'monthly', 'yearly']).default('monthly'),
    month: z.coerce.number().int().min(1).max(12).optional(),
    year: z.coerce.number().int().min(2000).max(2100).optional()
  })
});
