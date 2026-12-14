import crypto from 'crypto';
import { query } from '../config/db';
import { CategoryType } from '../types/domain';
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

interface CategoryRow {
  id: string;
  user_id: string;
  name: string;
  type: CategoryType;
  icon: string;
  color: string;
  is_default: boolean;
  created_at: Date;
  updated_at: Date;
}

export function formatCategory(row: CategoryRow) {
  return {
    _id: row.id,
    id: row.id,
    userId: row.user_id,
    name: row.name,
    type: row.type,
    icon: row.icon,
    color: row.color,
    isDefault: row.is_default,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export async function seedDefaultCategoriesForUser(userId: string) {
  const created = [];
  for (const cat of DEFAULT_CATEGORIES) {
    const id = crypto.randomUUID();
    const res = await query<CategoryRow>(
      `INSERT INTO pennypilot.categories (id, user_id, name, type, icon, color, is_default)
       VALUES ($1, $2, $3, $4, $5, $6, true)
       ON CONFLICT (user_id, name, type) DO NOTHING
       RETURNING *`,
      [id, userId, cat.name, cat.type, cat.icon, cat.color]
    );
    if (res.rows[0]) created.push(formatCategory(res.rows[0]));
  }
  return created;
}

export async function listCategories(userId: string, type?: CategoryType) {
  const res = type
    ? await query<CategoryRow>(
        `SELECT * FROM pennypilot.categories
         WHERE user_id = $1 AND type = $2
         ORDER BY is_default DESC, name ASC`,
        [userId, type]
      )
    : await query<CategoryRow>(
        `SELECT * FROM pennypilot.categories
         WHERE user_id = $1
         ORDER BY is_default DESC, name ASC`,
        [userId]
      );
  return res.rows.map(formatCategory);
}

export async function createCategory(
  userId: string,
  input: { name: string; type: CategoryType; icon: string; color: string }
) {
  const existing = await query<{ id: string }>(
    `SELECT id FROM pennypilot.categories
     WHERE user_id = $1 AND type = $2 AND LOWER(name) = LOWER($3)`,
    [userId, input.type, input.name.trim()]
  );
  if (existing.rows.length > 0) {
    throw new ApiError(
      409,
      `A ${input.type} category named "${input.name}" already exists`,
      'CATEGORY_EXISTS'
    );
  }

  const res = await query<CategoryRow>(
    `INSERT INTO pennypilot.categories (id, user_id, name, type, icon, color, is_default)
     VALUES ($1, $2, $3, $4, $5, $6, false)
     RETURNING *`,
    [
      crypto.randomUUID(),
      userId,
      input.name.trim(),
      input.type,
      input.icon,
      input.color
    ]
  );
  return formatCategory(res.rows[0]);
}

export async function updateCategory(
  userId: string,
  categoryId: string,
  updates: { name?: string; icon?: string; color?: string }
) {
  const existingRes = await query<CategoryRow>(
    `SELECT * FROM pennypilot.categories WHERE id = $1 AND user_id = $2`,
    [categoryId, userId]
  );
  const category = existingRes.rows[0];
  if (!category) {
    throw new ApiError(404, 'Category not found', 'CATEGORY_NOT_FOUND');
  }

  const nextName = updates.name ? updates.name.trim() : category.name;
  if (nextName.toLowerCase() !== category.name.toLowerCase()) {
    const dup = await query<{ id: string }>(
      `SELECT id FROM pennypilot.categories
       WHERE user_id = $1 AND type = $2 AND id <> $3 AND LOWER(name) = LOWER($4)`,
      [userId, category.type, categoryId, nextName]
    );
    if (dup.rows.length > 0) {
      throw new ApiError(
        409,
        `A ${category.type} category named "${nextName}" already exists`,
        'CATEGORY_EXISTS'
      );
    }
  }

  const res = await query<CategoryRow>(
    `UPDATE pennypilot.categories
     SET name = $1, icon = $2, color = $3, updated_at = NOW()
     WHERE id = $4 AND user_id = $5
     RETURNING *`,
    [
      nextName,
      updates.icon ?? category.icon,
      updates.color ?? category.color,
      categoryId,
      userId
    ]
  );
  return formatCategory(res.rows[0]);
}

export async function deleteCategory(userId: string, categoryId: string): Promise<void> {
  const existing = await query<{ id: string }>(
    `SELECT id FROM pennypilot.categories WHERE id = $1 AND user_id = $2`,
    [categoryId, userId]
  );
  if (existing.rows.length === 0) {
    throw new ApiError(404, 'Category not found', 'CATEGORY_NOT_FOUND');
  }

  const [txRes, budgetRes, recRes] = await Promise.all([
    query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM pennypilot.transactions WHERE user_id = $1 AND category_id = $2`,
      [userId, categoryId]
    ),
    query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM pennypilot.budgets WHERE user_id = $1 AND category_id = $2`,
      [userId, categoryId]
    ),
    query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM pennypilot.recurring_payments WHERE user_id = $1 AND category_id = $2`,
      [userId, categoryId]
    )
  ]);

  const inUse =
    Number(txRes.rows[0].count) > 0 ||
    Number(budgetRes.rows[0].count) > 0 ||
    Number(recRes.rows[0].count) > 0;

  if (inUse) {
    throw new ApiError(
      400,
      'Cannot delete category while it is referenced by transactions, budgets, or recurring payments',
      'CATEGORY_IN_USE'
    );
  }

  await query(`DELETE FROM pennypilot.categories WHERE id = $1 AND user_id = $2`, [
    categoryId,
    userId
  ]);
}

export async function resolveOrCreateCategoryByName(
  userId: string,
  name: string,
  type: CategoryType
) {
  const trimmed = name.trim();
  const existing = await query<CategoryRow>(
    `SELECT * FROM pennypilot.categories
     WHERE user_id = $1 AND type = $2 AND LOWER(name) = LOWER($3)`,
    [userId, type, trimmed]
  );
  if (existing.rows[0]) return formatCategory(existing.rows[0]);

  const created = await query<CategoryRow>(
    `INSERT INTO pennypilot.categories (id, user_id, name, type, icon, color, is_default)
     VALUES ($1, $2, $3, $4, 'tag', $5, false)
     RETURNING *`,
    [
      crypto.randomUUID(),
      userId,
      trimmed,
      type,
      type === 'income' ? '#10b981' : '#64748b'
    ]
  );
  return formatCategory(created.rows[0]);
}
