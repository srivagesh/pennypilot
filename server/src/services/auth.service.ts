import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import jwt, { SignOptions } from 'jsonwebtoken';
import { query } from '../config/db';
import { env } from '../config/env';
import { ThemePreference } from '../types/domain';
import { ApiError } from '../utils/ApiError';
import { seedDefaultCategoriesForUser } from './category.service';

const BCRYPT_ROUNDS = 12;

interface UserRow {
  id: string;
  name: string;
  email: string;
  password_hash?: string;
  currency: string;
  monthly_income_target_paise: string | number;
  theme_preference: ThemePreference;
  created_at: Date;
  updated_at: Date;
}

function signJwtToken(user: { id: string; email: string }): string {
  return jwt.sign({ sub: user.id, email: user.email }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn']
  });
}

export function sanitizeUser(row: UserRow) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    currency: row.currency,
    monthlyIncomeTargetPaise: Number(row.monthly_income_target_paise),
    themePreference: row.theme_preference,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export async function registerUser(input: {
  name: string;
  email: string;
  password: string;
  monthlyIncomeTarget?: number;
}) {
  const email = input.email.trim().toLowerCase();
  const existing = await query<{ id: string }>(
    `SELECT id FROM pennypilot.users WHERE email = $1`,
    [email]
  );
  if (existing.rows.length > 0) {
    throw new ApiError(409, 'An account with this email already exists', 'EMAIL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const userId = crypto.randomUUID();

  const res = await query<UserRow>(
    `INSERT INTO pennypilot.users (id, name, email, password_hash, monthly_income_target_paise)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, name, email, currency, monthly_income_target_paise, theme_preference, created_at, updated_at`,
    [userId, input.name.trim(), email, passwordHash, input.monthlyIncomeTarget ?? 0]
  );

  const user = res.rows[0];
  await seedDefaultCategoriesForUser(user.id);

  const token = signJwtToken(user);
  return { user: sanitizeUser(user), token };
}

export async function loginUser(input: { email: string; password: string }) {
  const email = input.email.trim().toLowerCase();
  const res = await query<UserRow>(
    `SELECT id, name, email, password_hash, currency, monthly_income_target_paise, theme_preference, created_at, updated_at
     FROM pennypilot.users WHERE email = $1`,
    [email]
  );
  const user = res.rows[0];
  if (!user || !user.password_hash) {
    throw new ApiError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const isMatch = await bcrypt.compare(input.password, user.password_hash);
  if (!isMatch) {
    throw new ApiError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const token = signJwtToken(user);
  return { user: sanitizeUser(user), token };
}

export async function getProfile(userId: string) {
  const res = await query<UserRow>(
    `SELECT id, name, email, currency, monthly_income_target_paise, theme_preference, created_at, updated_at
     FROM pennypilot.users WHERE id = $1`,
    [userId]
  );
  const user = res.rows[0];
  if (!user) {
    throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
  }
  return sanitizeUser(user);
}

export async function updateProfile(
  userId: string,
  updates: {
    name?: string;
    monthlyIncomeTarget?: number;
    themePreference?: ThemePreference;
    currency?: string;
  }
) {
  const currentRes = await query<UserRow>(
    `SELECT id, name, email, currency, monthly_income_target_paise, theme_preference, created_at, updated_at
     FROM pennypilot.users WHERE id = $1`,
    [userId]
  );
  const current = currentRes.rows[0];
  if (!current) {
    throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
  }

  const res = await query<UserRow>(
    `UPDATE pennypilot.users
     SET name = $1,
         monthly_income_target_paise = $2,
         theme_preference = $3,
         currency = $4,
         updated_at = NOW()
     WHERE id = $5
     RETURNING id, name, email, currency, monthly_income_target_paise, theme_preference, created_at, updated_at`,
    [
      updates.name !== undefined ? updates.name.trim() : current.name,
      updates.monthlyIncomeTarget !== undefined
        ? updates.monthlyIncomeTarget
        : Number(current.monthly_income_target_paise),
      updates.themePreference ?? current.theme_preference,
      updates.currency ?? current.currency,
      userId
    ]
  );

  return sanitizeUser(res.rows[0]);
}

export async function changePassword(
  userId: string,
  input: { currentPassword: string; newPassword: string }
) {
  const res = await query<{ id: string; password_hash: string }>(
    `SELECT id, password_hash FROM pennypilot.users WHERE id = $1`,
    [userId]
  );
  const user = res.rows[0];
  if (!user) {
    throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
  }

  const isValid = await bcrypt.compare(input.currentPassword, user.password_hash);
  if (!isValid) {
    throw new ApiError(400, 'Current password is incorrect', 'INVALID_PASSWORD');
  }

  const nextHash = await bcrypt.hash(input.newPassword, BCRYPT_ROUNDS);
  await query(
    `UPDATE pennypilot.users SET password_hash = $1, updated_at = NOW() WHERE id = $2`,
    [nextHash, userId]
  );
}
