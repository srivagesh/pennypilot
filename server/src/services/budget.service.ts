import mongoose from 'mongoose';
import { Budget } from '../models/Budget';
import { Category } from '../models/Category';
import { Transaction } from '../models/Transaction';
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

export async function listBudgetsWithStats(
  userId: mongoose.Types.ObjectId,
  month?: number,
  year?: number
): Promise<BudgetWithStats[]> {
  const now = new Date();
  const targetMonth = month ?? now.getUTCMonth() + 1;
  const targetYear = year ?? now.getUTCFullYear();

  const budgets = await Budget.find({
    userId,
    month: targetMonth,
    year: targetYear
  }).populate('categoryId', 'name color icon type');

  if (budgets.length === 0) return [];

  const categoryIds = budgets
    .map((b) => (b.categoryId as unknown as { _id: mongoose.Types.ObjectId })?._id)
    .filter(Boolean);

  const currentRange = getMonthRange(targetYear, targetMonth);
  const prev = getPreviousMonth(targetYear, targetMonth);
  const prevRange = getMonthRange(prev.year, prev.month);

  const [currentSpendAgg, prevSpendAgg] = await Promise.all([
    Transaction.aggregate<{ _id: mongoose.Types.ObjectId; totalPaise: number }>([
      {
        $match: {
          userId,
          type: 'expense',
          categoryId: { $in: categoryIds },
          date: { $gte: currentRange.start, $lte: currentRange.end }
        }
      },
      { $group: { _id: '$categoryId', totalPaise: { $sum: '$amountPaise' } } }
    ]),
    Transaction.aggregate<{ _id: mongoose.Types.ObjectId; totalPaise: number }>([
      {
        $match: {
          userId,
          type: 'expense',
          categoryId: { $in: categoryIds },
          date: { $gte: prevRange.start, $lte: prevRange.end }
        }
      },
      { $group: { _id: '$categoryId', totalPaise: { $sum: '$amountPaise' } } }
    ])
  ]);

  const currentMap = new Map(
    currentSpendAgg.map((row) => [row._id.toString(), row.totalPaise])
  );
  const prevMap = new Map(
    prevSpendAgg.map((row) => [row._id.toString(), row.totalPaise])
  );

  return budgets.map((budget) => {
    const cat = budget.categoryId as unknown as {
      _id: mongoose.Types.ObjectId;
      name: string;
      color: string;
      icon: string;
    };
    const catId = cat._id.toString();
    const spentPaise = currentMap.get(catId) ?? 0;
    const previousMonthSpentPaise = prevMap.get(catId) ?? 0;
    const remainingPaise = budget.limitPaise - spentPaise;
    const utilizationPercent = calculateRatePercent(spentPaise, budget.limitPaise);

    let status: 'ok' | 'warning' | 'exceeded' = 'ok';
    if (utilizationPercent >= 100) status = 'exceeded';
    else if (utilizationPercent >= budget.alertThresholdPercent) status = 'warning';

    return {
      id: budget._id.toString(),
      categoryId: catId,
      categoryName: cat.name,
      categoryColor: cat.color,
      categoryIcon: cat.icon,
      month: budget.month,
      year: budget.year,
      limitPaise: budget.limitPaise,
      spentPaise,
      remainingPaise,
      utilizationPercent,
      previousMonthSpentPaise,
      monthOverMonthDeltaPaise: spentPaise - previousMonthSpentPaise,
      alertThresholdPercent: budget.alertThresholdPercent,
      status
    };
  });
}

export async function createBudget(
  userId: mongoose.Types.ObjectId,
  input: {
    categoryId: string;
    month: number;
    year: number;
    limit: number;
    alertThresholdPercent: number;
  }
) {
  const category = await Category.findOne({
    _id: input.categoryId,
    userId,
    type: 'expense'
  });
  if (!category) {
    throw new ApiError(
      404,
      'Expense category not found for your account',
      'CATEGORY_NOT_FOUND'
    );
  }

  const existing = await Budget.findOne({
    userId,
    categoryId: category._id,
    month: input.month,
    year: input.year
  });
  if (existing) {
    throw new ApiError(
      409,
      `A budget for ${category.name} already exists for ${input.month}/${input.year}`,
      'BUDGET_EXISTS'
    );
  }

  const budget = await Budget.create({
    userId,
    categoryId: category._id,
    month: input.month,
    year: input.year,
    limitPaise: input.limit,
    alertThresholdPercent: input.alertThresholdPercent
  });

  await evaluateBudgetAlertsForCategory(
    userId,
    category._id,
    input.year,
    input.month
  );

  const stats = await listBudgetsWithStats(userId, input.month, input.year);
  return stats.find((b) => b.id === budget._id.toString()) ?? budget;
}

export async function updateBudget(
  userId: mongoose.Types.ObjectId,
  budgetId: string,
  updates: { limit?: number; alertThresholdPercent?: number }
) {
  const budget = await Budget.findOne({ _id: budgetId, userId });
  if (!budget) {
    throw new ApiError(404, 'Budget not found', 'BUDGET_NOT_FOUND');
  }

  if (updates.limit !== undefined) budget.limitPaise = updates.limit;
  if (updates.alertThresholdPercent !== undefined) {
    budget.alertThresholdPercent = updates.alertThresholdPercent;
  }

  await budget.save();
  await evaluateBudgetAlertsForCategory(
    userId,
    budget.categoryId,
    budget.year,
    budget.month
  );

  const stats = await listBudgetsWithStats(userId, budget.month, budget.year);
  return stats.find((b) => b.id === budget._id.toString()) ?? budget;
}

export async function deleteBudget(
  userId: mongoose.Types.ObjectId,
  budgetId: string
): Promise<void> {
  const budget = await Budget.findOneAndDelete({ _id: budgetId, userId });
  if (!budget) {
    throw new ApiError(404, 'Budget not found', 'BUDGET_NOT_FOUND');
  }
}

export async function evaluateBudgetAlertsForCategory(
  userId: mongoose.Types.ObjectId,
  categoryId: mongoose.Types.ObjectId,
  year: number,
  month: number
): Promise<void> {
  const budget = await Budget.findOne({ userId, categoryId, year, month }).populate(
    'categoryId',
    'name'
  );
  if (!budget) return;

  const { start, end } = getMonthRange(year, month);
  const agg = await Transaction.aggregate<{ totalPaise: number }>([
    {
      $match: {
        userId,
        type: 'expense',
        categoryId,
        date: { $gte: start, $lte: end }
      }
    },
    { $group: { _id: null, totalPaise: { $sum: '$amountPaise' } } }
  ]);

  const spentPaise = agg[0]?.totalPaise ?? 0;
  const utilization = calculateRatePercent(spentPaise, budget.limitPaise);
  const categoryName =
    (budget.categoryId as unknown as { name?: string })?.name ?? 'Category';

  if (utilization >= 100) {
    await createDeduplicatedNotification({
      userId,
      type: 'budget_exceeded',
      title: `Budget exceeded: ${categoryName}`,
      message: `You have spent ${formatINR(spentPaise)} against your ${formatINR(budget.limitPaise)} ${categoryName} budget (${utilization}%).`,
      relatedEntityId: budget._id,
      dedupKey: `budget_exceeded:${budget._id}:${year}-${month}`
    });
  } else if (utilization >= budget.alertThresholdPercent) {
    await createDeduplicatedNotification({
      userId,
      type: 'budget_warning',
      title: `Approaching budget limit: ${categoryName}`,
      message: `${categoryName} spending is at ${utilization}% (${formatINR(spentPaise)} of ${formatINR(budget.limitPaise)}).`,
      relatedEntityId: budget._id,
      dedupKey: `budget_warning:${budget._id}:${year}-${month}`
    });
  }
}
