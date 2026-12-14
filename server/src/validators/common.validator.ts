import { z } from 'zod';
import { rupeesToPaise } from '../utils/money';

export const objectIdSchema = z
  .string()
  .uuid({ message: 'Invalid ID format' });

export const idParamSchema = z.object({
  id: objectIdSchema
});

export const positiveRupeesToPaiseSchema = z
  .union([z.number(), z.string()])
  .transform((val, ctx) => {
    try {
      const paise = rupeesToPaise(val);
      if (paise <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Amount must be greater than 0'
        });
        return z.NEVER;
      }
      return paise;
    } catch {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Amount must be a valid number with up to 2 decimal places'
      });
      return z.NEVER;
    }
  });

export const nonNegativeRupeesToPaiseSchema = z
  .union([z.number(), z.string()])
  .transform((val, ctx) => {
    try {
      const paise = rupeesToPaise(val);
      if (paise < 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Amount cannot be negative'
        });
        return z.NEVER;
      }
      return paise;
    } catch {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Amount must be a valid number with up to 2 decimal places'
      });
      return z.NEVER;
    }
  });

export const monthYearQuerySchema = z.object({
  month: z.coerce.number().int().min(1).max(12).optional(),
  year: z.coerce.number().int().min(2000).max(2100).optional()
});
