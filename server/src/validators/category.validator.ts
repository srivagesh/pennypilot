import { z } from 'zod';
import { idParamSchema } from './common.validator';

export const createCategorySchema = z.object({
  body: z.object({
    name: z.string().trim().min(1, 'Category name is required').max(40),
    type: z.enum(['income', 'expense']),
    icon: z.string().trim().min(1).max(30).default('tag'),
    color: z
      .string()
      .regex(/^#[0-9A-Fa-f]{6}$/, 'Color must be a valid hex code')
      .default('#10b981')
  })
});

export const updateCategorySchema = z.object({
  params: idParamSchema,
  body: z.object({
    name: z.string().trim().min(1).max(40).optional(),
    icon: z.string().trim().min(1).max(30).optional(),
    color: z
      .string()
      .regex(/^#[0-9A-Fa-f]{6}$/, 'Color must be a valid hex code')
      .optional()
  })
});
