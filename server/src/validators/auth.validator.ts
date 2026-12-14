import { z } from 'zod';
import { nonNegativeRupeesToPaiseSchema } from './common.validator';

export const registerSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
    email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128, 'Password is too long'),
    monthlyIncomeTarget: nonNegativeRupeesToPaiseSchema.optional()
  })
});

export const loginSchema = z.object({
  body: z.object({
    email: z.string().trim().email('Valid email is required').toLowerCase(),
    password: z.string().min(1, 'Password is required')
  })
});

export const updateProfileSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(80).optional(),
    monthlyIncomeTarget: nonNegativeRupeesToPaiseSchema.optional(),
    themePreference: z.enum(['light', 'dark', 'system']).optional(),
    currency: z.enum(['INR']).optional()
  })
});

export const changePasswordSchema = z.object({
  body: z
    .object({
      currentPassword: z.string().min(1, 'Current password is required'),
      newPassword: z
        .string()
        .min(8, 'New password must be at least 8 characters')
        .max(128)
    })
    .refine((data) => data.currentPassword !== data.newPassword, {
      message: 'New password must differ from current password',
      path: ['newPassword']
    })
});
