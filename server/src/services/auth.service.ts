import bcrypt from 'bcryptjs';
import jwt, { SignOptions } from 'jsonwebtoken';
import mongoose from 'mongoose';
import { env } from '../config/env';
import { IUser, ThemePreference, User } from '../models/User';
import { ApiError } from '../utils/ApiError';
import { seedDefaultCategoriesForUser } from './category.service';

const BCRYPT_ROUNDS = 12;

function signJwtToken(user: IUser): string {
  const payload = { sub: user._id.toString(), email: user.email };
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn']
  });
}

export function sanitizeUser(user: IUser) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    currency: user.currency,
    monthlyIncomeTargetPaise: user.monthlyIncomeTargetPaise,
    themePreference: user.themePreference,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt
  };
}

export async function registerUser(input: {
  name: string;
  email: string;
  password: string;
  monthlyIncomeTarget?: number;
}) {
  const existing = await User.findOne({ email: input.email.toLowerCase() });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists', 'EMAIL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const user = await User.create({
    name: input.name,
    email: input.email.toLowerCase(),
    passwordHash,
    monthlyIncomeTargetPaise: input.monthlyIncomeTarget ?? 0
  });

  await seedDefaultCategoriesForUser(user._id);

  const token = signJwtToken(user);
  return { user: sanitizeUser(user), token };
}

export async function loginUser(input: { email: string; password: string }) {
  const user = await User.findOne({ email: input.email.toLowerCase() }).select(
    '+passwordHash'
  );
  if (!user) {
    throw new ApiError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const isMatch = await bcrypt.compare(input.password, user.passwordHash);
  if (!isMatch) {
    throw new ApiError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const token = signJwtToken(user);
  return { user: sanitizeUser(user), token };
}

export async function getProfile(userId: mongoose.Types.ObjectId) {
  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
  }
  return sanitizeUser(user);
}

export async function updateProfile(
  userId: mongoose.Types.ObjectId,
  updates: {
    name?: string;
    monthlyIncomeTarget?: number;
    themePreference?: ThemePreference;
    currency?: string;
  }
) {
  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
  }

  if (updates.name !== undefined) user.name = updates.name;
  if (updates.monthlyIncomeTarget !== undefined) {
    user.monthlyIncomeTargetPaise = updates.monthlyIncomeTarget;
  }
  if (updates.themePreference !== undefined) {
    user.themePreference = updates.themePreference;
  }
  if (updates.currency !== undefined) user.currency = updates.currency;

  await user.save();
  return sanitizeUser(user);
}

export async function changePassword(
  userId: mongoose.Types.ObjectId,
  input: { currentPassword: string; newPassword: string }
) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) {
    throw new ApiError(404, 'User not found', 'USER_NOT_FOUND');
  }

  const isValid = await bcrypt.compare(input.currentPassword, user.passwordHash);
  if (!isValid) {
    throw new ApiError(400, 'Current password is incorrect', 'INVALID_PASSWORD');
  }

  user.passwordHash = await bcrypt.hash(input.newPassword, BCRYPT_ROUNDS);
  await user.save();
}
