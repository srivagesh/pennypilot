import crypto from 'crypto';
import { query } from '../config/db';
import { ApiError } from '../utils/ApiError';
import { getMonthRange, getPreviousMonth } from '../utils/date';
import { calculateRatePercent, formatINR } from '../utils/money';
import { createDeduplicatedNotification } from './notification.service';

export interface BudgetWithStats {
  id: string;
  categoryId: string;
  categoryName: string;
  categoryColor: string;
  categoryIcon: string;
  month: number;
  year: number;
  limitPaise: number;
  spentPaise: number;
  remainingPaise: number;
  utilizationPercent: number;
  previousMonthSpentPaise: number;
  monthOverMonthDeltaPaise: number;
  alertThresholdPercent: number;
  status: 'ok' | 'warning' | 'exceeded';
}

interface BudgetJoinRow {
  id: string;
  category_id: string;
  category_name: string;
  category_color: string;
  category_icon: string;
  month: number;
  year: number;
  limit_paise: string | number;
  alert_threshold_percent: number;
}

export async function listBudgetsWithStats(
  userId: string,
  month?: number,
  year?: number
): Promise<BudgetWithStats[]> {
  const now = new Date();
  const targetMonth = month ?? now.getUTCMonth() + 1;
  const targetYear = year ?? now.getUTCFullYear();

  const budgetsRes = await query<BudgetJoinRow>(
    `SELECT b.id, b.category_id, c.name AS category_name, c.color AS category_color,
            c.icon AS category_icon, b.month, b.year, b.limit_paise, b.alert_threshold_percent
     FROM pennypilot.budgets b
     JOIN pennypilot.categories c ON c.id = b.category_id
     WHERE b.user_id = $1 AND b.month = $2 AND b.year = $3
     ORDER BY c.name ASC`,
    [userId, targetMonth, targetYear]
  );

  if (budgetsRes.rows.length === 0) return [];

  const currentRange = getMonthRange(targetYear, targetMonth);
  const prev = getPreviousMonth(targetYear, targetMonth);
  const prevRange = getMonthRange(prev.year, prev.month);

  const [curAgg, prevAgg] = await Promise.all([
    query<{ category_id: string; total_paise: string }>(
      `SELECT category_id, COALESCE(SUM(amount_paise), 0)::text AS total_paise
       FROM pennypilot.transactions
       WHERE user_id = $1 AND type = 'expense' AND date >= $2 AND date <= $3
       GROUP BY category_id`,
      [userId, currentRange.start, currentRange.end]
    ),
    query<{ category_id: string; total_paise: string }>(
      `SELECT category_id, COALESCE(SUM(amount_paise), 0)::text AS total_paise
       FROM pennypilot.transactions
       WHERE user_id = $1 AND type = 'expense' AND date >= $2 AND date <= $3
       GROUP BY category_id`,
      [userId, prevRange.start, prevRange.end]
    )
  ]);

  const currentMap = new Map(
    curAgg.rows.map((r) => [r.category_id, Number(r.total_paise)])
  );
  const prevMap = new Map(
    prevAgg.rows.map((r) => [r.category_id, Number(r.total_paise)])
  );

  return budgetsRes.rows.map((b) => {
    const limitPaise = Number(b.limit_paise);
    const spentPaise = currentMap.get(b.category_id) ?? 0;
    const previousMonthSpentPaise = prevMap.get(b.category_id) ?? 0;
    const remainingPaise = limitPaise - spentPaise;
    const utilizationPercent = calculateRatePercent(spentPaise, limitPaise);

    let status: 'ok' | 'warning' | 'exceeded' = 'ok';
    if (utilizationPercent >= 100) status = 'exceeded';
    else if (utilizationPercent >= b.alert_threshold_percent) status = 'warning';

    return {
      id: b.id,
      categoryId: b.category_id,
      categoryName: b.category_name,
      categoryColor: b.category_color,
      categoryIcon: b.category_icon,
      month: b.month,
      year: b.year,
      limitPaise,
      spentPaise,
      remainingPaise,
      utilizationPercent,
      previousMonthSpentPaise,
      monthOverMonthDeltaPaise: spentPaise - previousMonthSpentPaise,
      alertThresholdPercent: b.alert_threshold_percent,
      status
    };
  });
}

export async function createBudget(
  userId: string,
  input: {
    categoryId: string;
    month: number;
    year: number;
    limit: number;
    alertThresholdPercent: number;
  }
) {
  const catRes = await query<{ id: string; name: string }>(
    `SELECT id, name FROM pennypilot.categories
     WHERE id = $1 AND user_id = $2 AND type = 'expense'`,
    [input.categoryId, userId]
  );
  const category = catRes.rows[0];
  if (!category) {
    throw new ApiError(
      404,
      'Expense category not found for your account',
      'CATEGORY_NOT_FOUND'
    );
  }

  const existing = await query<{ id: string }>(
    `SELECT id FROM pennypilot.budgets
     WHERE user_id = $1 AND category_id = $2 AND month = $3 AND year = $4`,
    [userId, category.id, input.month, input.year]
  );
  if (existing.rows.length > 0) {
    throw new ApiError(
      409,
      `A budget for ${category.name} already exists for ${input.month}/${input.year}`,
      'BUDGET_EXISTS'
    );
  }

  const budgetId = crypto.randomUUID();
  await query(
    `INSERT INTO pennypilot.budgets
       (id, user_id, category_id, month, year, limit_paise, alert_threshold_percent)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      budgetId,
      userId,
      category.id,
      input.month,
      input.year,
      input.limit,
      input.alertThresholdPercent
    ]
  );

  await evaluateBudgetAlertsForCategory(userId, category.id, input.year, input.month);

  const stats = await listBudgetsWithStats(userId, input.month, input.year);
  return stats.find((b) => b.id === budgetId)!;
}

export async function updateBudget(
  userId: string,
  budgetId: string,
  updates: { limit?: number; alertThresholdPercent?: number }
) {
  const curRes = await query<{
    id: string;
    category_id: string;
    month: number;
    year: number;
    limit_paise: string | number;
    alert_threshold_percent: number;
  }>(
    `SELECT id, category_id, month, year, limit_paise, alert_threshold_percent
     FROM pennypilot.budgets WHERE id = $1 AND user_id = $2`,
    [budgetId, userId]
  );
  const current = curRes.rows[0];
  if (!current) {
    throw new ApiError(404, 'Budget not found', 'BUDGET_NOT_FOUND');
  }

  await query(
    `UPDATE pennypilot.budgets
     SET limit_paise = $1, alert_threshold_percent = $2, updated_at = NOW()
     WHERE id = $3 AND user_id = $4`,
    [
      updates.limit ?? Number(current.limit_paise),
      updates.alertThresholdPercent ?? current.alert_threshold_percent,
      budgetId,
      userId
    ]
  );

  await evaluateBudgetAlertsForCategory(
    userId,
    current.category_id,
    current.year,
    current.month
  );

  const stats = await listBudgetsWithStats(userId, current.month, current.year);
  return stats.find((b) => b.id === budgetId)!;
}

export async function deleteBudget(userId: string, budgetId: string): Promise<void> {
  const res = await query(
    `DELETE FROM pennypilot.budgets WHERE id = $1 AND user_id = $2`,
    [budgetId, userId]
  );
  if ((res.rowCount ?? 0) === 0) {
    throw new ApiError(404, 'Budget not found', 'BUDGET_NOT_FOUND');
  }
}

export async function evaluateBudgetAlertsForCategory(
  userId: string,
  categoryId: string,
  year: number,
  month: number
): Promise<void> {
  const budgetRes = await query<{
    id: string;
    limit_paise: string | number;
    alert_threshold_percent: number;
    category_name: string;
  }>(
    `SELECT b.id, b.limit_paise, b.alert_threshold_percent, c.name AS category_name
     FROM pennypilot.budgets b
     JOIN pennypilot.categories c ON c.id = b.category_id
     WHERE b.user_id = $1 AND b.category_id = $2 AND b.year = $3 AND b.month = $4`,
    [userId, categoryId, year, month]
  );

  const budget = budgetRes.rows[0];
  if (!budget) return;

  const { start, end } = getMonthRange(year, month);
  const agg = await query<{ total_paise: string }>(
    `SELECT COALESCE(SUM(amount_paise), 0)::text AS total_paise
     FROM pennypilot.transactions
     WHERE user_id = $1 AND type = 'expense' AND category_id = $2 AND date >= $3 AND date <= $4`,
    [userId, categoryId, start, end]
  );

  const spentPaise = Number(agg.rows[0]?.total_paise || '0');
  const limitPaise = Number(budget.limit_paise);
  const utilization = calculateRatePercent(spentPaise, limitPaise);

  if (utilization >= 100) {
    await createDeduplicatedNotification({
      userId,
      type: 'budget_exceeded',
      title: `Budget exceeded: ${budget.category_name}`,
      message: `You have spent ${formatINR(spentPaise)} against your ${formatINR(limitPaise)} ${budget.category_name} budget (${utilization}%).`,
      relatedEntityId: budget.id,
      dedupKey: `budget_exceeded:${budget.id}:${year}-${month}`
    });
  } else if (utilization >= budget.alert_threshold_percent) {
    await createDeduplicatedNotification({
      userId,
      type: 'budget_warning',
      title: `Approaching budget limit: ${budget.category_name}`,
      message: `${budget.category_name} spending is at ${utilization}% (${formatINR(spentPaise)} of ${formatINR(limitPaise)}).`,
      relatedEntityId: budget.id,
      dedupKey: `budget_warning:${budget.id}:${year}-${month}`
    });
  }
}
