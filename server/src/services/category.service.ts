import mongoose from 'mongoose';
import { Budget } from '../models/Budget';
import { Category, CategoryType, ICategory } from '../models/Category';
import { RecurringPayment } from '../models/RecurringPayment';
import { Transaction } from '../models/Transaction';
import { ApiError } from '../utils/ApiError';

export const DEFAULT_CATEGORIES: Array<{
  name: string;
  type: CategoryType;
  icon: string;
  color: string;
}> = [
  { name: 'Food', type: 'expense', icon: 'utensils', color: '#f97316' },
  { name: 'Shopping', type: 'expense', icon: 'shopping-bag', color: '#ec4899' },
  { name: 'Transport', type: 'expense', icon: 'car', color: '#3b82f6' },
  { name: 'Education', type: 'expense', icon: 'graduation-cap', color: '#8b5cf6' },
  { name: 'Healthcare', type: 'expense', icon: 'heart-pulse', color: '#ef4444' },
  { name: 'Rent', type: 'expense', icon: 'home', color: '#14b8a6' },
  { name: 'Entertainment', type: 'expense', icon: 'film', color: '#eab308' },
  { name: 'Utilities', type: 'expense', icon: 'zap', color: '#6366f1' },
  { name: 'Salary', type: 'income', icon: 'briefcase', color: '#10b981' },
  { name: 'Freelance', type: 'income', icon: 'laptop', color: '#06b6d4' },
  { name: 'Investment', type: 'income', icon: 'trending-up', color: '#22c55e' },
  { name: 'Other Income', type: 'income', icon: 'coins', color: '#84cc16' }
];

export async function seedDefaultCategoriesForUser(
  userId: mongoose.Types.ObjectId
): Promise<ICategory[]> {
  const docs = DEFAULT_CATEGORIES.map((cat) => ({
    userId,
    name: cat.name,
    type: cat.type,
    icon: cat.icon,
    color: cat.color,
    isDefault: true
  }));

  return Category.insertMany(docs, { ordered: false });
}

export async function listCategories(
  userId: mongoose.Types.ObjectId,
  type?: CategoryType
): Promise<ICategory[]> {
  const filter: Record<string, unknown> = { userId };
  if (type) filter.type = type;
  return Category.find(filter).sort({ isDefault: -1, name: 1 });
}

export async function createCategory(
  userId: mongoose.Types.ObjectId,
  input: { name: string; type: CategoryType; icon: string; color: string }
): Promise<ICategory> {
  const existing = await Category.findOne({
    userId,
    type: input.type,
    name: { $regex: new RegExp(`^${input.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }
  });

  if (existing) {
    throw new ApiError(
      409,
      `A ${input.type} category named "${input.name}" already exists`,
      'CATEGORY_EXISTS'
    );
  }

  return Category.create({
    userId,
    name: input.name,
    type: input.type,
    icon: input.icon,
    color: input.color,
    isDefault: false
  });
}

export async function updateCategory(
  userId: mongoose.Types.ObjectId,
  categoryId: string,
  updates: { name?: string; icon?: string; color?: string }
): Promise<ICategory> {
  const category = await Category.findOne({ _id: categoryId, userId });
  if (!category) {
    throw new ApiError(404, 'Category not found', 'CATEGORY_NOT_FOUND');
  }

  if (updates.name && updates.name.toLowerCase() !== category.name.toLowerCase()) {
    const duplicate = await Category.findOne({
      userId,
      type: category.type,
      _id: { $ne: category._id },
      name: {
        $regex: new RegExp(`^${updates.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i')
      }
    });
    if (duplicate) {
      throw new ApiError(
        409,
        `A ${category.type} category named "${updates.name}" already exists`,
        'CATEGORY_EXISTS'
      );
    }
    category.name = updates.name;
  }

  if (updates.icon !== undefined) category.icon = updates.icon;
  if (updates.color !== undefined) category.color = updates.color;

  await category.save();
  return category;
}

export async function deleteCategory(
  userId: mongoose.Types.ObjectId,
  categoryId: string
): Promise<void> {
  const category = await Category.findOne({ _id: categoryId, userId });
  if (!category) {
    throw new ApiError(404, 'Category not found', 'CATEGORY_NOT_FOUND');
  }

  const [txCount, budgetCount, recurringCount] = await Promise.all([
    Transaction.countDocuments({ userId, categoryId: category._id }),
    Budget.countDocuments({ userId, categoryId: category._id }),
    RecurringPayment.countDocuments({ userId, categoryId: category._id })
  ]);

  if (txCount > 0 || budgetCount > 0 || recurringCount > 0) {
    throw new ApiError(
      400,
      'Cannot delete category while it is referenced by transactions, budgets, or recurring payments',
      'CATEGORY_IN_USE'
    );
  }

  await category.deleteOne();
}

export async function resolveOrCreateCategoryByName(
  userId: mongoose.Types.ObjectId,
  name: string,
  type: CategoryType
): Promise<ICategory> {
  const escaped = name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const existing = await Category.findOne({
    userId,
    type,
    name: { $regex: new RegExp(`^${escaped}$`, 'i') }
  });
  if (existing) return existing;

  return Category.create({
    userId,
    name: name.trim(),
    type,
    icon: 'tag',
    color: type === 'income' ? '#10b981' : '#64748b',
    isDefault: false
  });
}
