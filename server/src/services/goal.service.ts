import crypto from 'crypto';
import { query, withTransaction } from '../config/db';
import { GoalCategory, GoalStatus } from '../types/domain';
import { ApiError } from '../utils/ApiError';
import { calculateRatePercent, formatINR } from '../utils/money';
import { createDeduplicatedNotification } from './notification.service';

interface GoalRow {
  id: string;
  user_id: string;
  title: string;
  category: GoalCategory;
  target_amount_paise: string | number;
  saved_amount_paise: string | number;
  target_date: Date | null;
  status: GoalStatus;
  created_at: Date;
  updated_at: Date;
}

interface ContributionRow {
  id: string;
  goal_id: string;
  amount_paise: string | number;
  note: string;
  date: Date;
}

function formatGoalResponse(goal: GoalRow, contributions: ContributionRow[]) {
  const targetAmountPaise = Number(goal.target_amount_paise);
  const savedAmountPaise = Number(goal.saved_amount_paise);
  const remainingPaise = Math.max(0, targetAmountPaise - savedAmountPaise);
  const progressPercent = Math.min(
    100,
    calculateRatePercent(savedAmountPaise, targetAmountPaise)
  );

  return {
    id: goal.id,
    title: goal.title,
    category: goal.category,
    targetAmountPaise,
    savedAmountPaise,
    remainingPaise,
    progressPercent,
    targetDate: goal.target_date,
    status: goal.status,
    contributions: contributions.map((c) => ({
      id: c.id,
      amountPaise: Number(c.amount_paise),
      note: c.note,
      date: c.date
    })),
    createdAt: goal.created_at,
    updatedAt: goal.updated_at
  };
}

export async function listGoals(userId: string) {
  const [goalsRes, contribRes] = await Promise.all([
    query<GoalRow>(
      `SELECT * FROM pennypilot.financial_goals WHERE user_id = $1 ORDER BY created_at DESC`,
      [userId]
    ),
    query<ContributionRow>(
      `SELECT id, goal_id, amount_paise, note, date
       FROM pennypilot.goal_contributions
       WHERE user_id = $1
       ORDER BY date DESC`,
      [userId]
    )
  ]);

  const byGoal = new Map<string, ContributionRow[]>();
  for (const c of contribRes.rows) {
    const arr = byGoal.get(c.goal_id) ?? [];
    arr.push(c);
    byGoal.set(c.goal_id, arr);
  }

  return goalsRes.rows.map((g) => formatGoalResponse(g, byGoal.get(g.id) ?? []));
}

export async function createGoal(
  userId: string,
  input: {
    title: string;
    category: GoalCategory;
    targetAmount: number;
    savedAmount?: number;
    targetDate?: Date | null;
  }
) {
  const savedAmountPaise = input.savedAmount ?? 0;
  const status: GoalStatus =
    savedAmountPaise >= input.targetAmount ? 'completed' : 'active';
  const goalId = crypto.randomUUID();

  const { goal, contribs } = await withTransaction(async (client) => {
    const gRes = await client.query<GoalRow>(
      `INSERT INTO pennypilot.financial_goals
         (id, user_id, title, category, target_amount_paise, saved_amount_paise, target_date, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        goalId,
        userId,
        input.title.trim(),
        input.category,
        input.targetAmount,
        savedAmountPaise,
        input.targetDate ?? null,
        status
      ]
    );

    const contributions: ContributionRow[] = [];
    if (savedAmountPaise > 0) {
      const cRes = await client.query<ContributionRow>(
        `INSERT INTO pennypilot.goal_contributions
           (id, goal_id, user_id, amount_paise, note, date)
         VALUES ($1, $2, $3, $4, 'Initial savings', NOW())
         RETURNING id, goal_id, amount_paise, note, date`,
        [crypto.randomUUID(), goalId, userId, savedAmountPaise]
      );
      contributions.push(cRes.rows[0]);
    }

    return { goal: gRes.rows[0], contribs: contributions };
  });

  if (status === 'completed') {
    await createDeduplicatedNotification({
      userId,
      type: 'goal_milestone',
      title: `Goal achieved: ${goal.title}`,
      message: `Congratulations! You reached your ${formatINR(input.targetAmount)} goal for ${goal.title}.`,
      relatedEntityId: goal.id,
      dedupKey: `goal_completed:${goal.id}`
    });
  }

  return formatGoalResponse(goal, contribs);
}

export async function updateGoal(
  userId: string,
  goalId: string,
  updates: {
    title?: string;
    category?: GoalCategory;
    targetAmount?: number;
    targetDate?: Date | null;
    status?: GoalStatus;
  }
) {
  const curRes = await query<GoalRow>(
    `SELECT * FROM pennypilot.financial_goals WHERE id = $1 AND user_id = $2`,
    [goalId, userId]
  );
  const current = curRes.rows[0];
  if (!current) {
    throw new ApiError(404, 'Financial goal not found', 'GOAL_NOT_FOUND');
  }

  const nextTarget = updates.targetAmount ?? Number(current.target_amount_paise);
  const saved = Number(current.saved_amount_paise);
  let nextStatus = updates.status ?? current.status;
  if (saved >= nextTarget && nextStatus !== 'paused') nextStatus = 'completed';
  else if (saved < nextTarget && nextStatus === 'completed') nextStatus = 'active';

  const res = await query<GoalRow>(
    `UPDATE pennypilot.financial_goals
     SET title = $1, category = $2, target_amount_paise = $3,
         target_date = $4, status = $5, updated_at = NOW()
     WHERE id = $6 AND user_id = $7
     RETURNING *`,
    [
      updates.title !== undefined ? updates.title.trim() : current.title,
      updates.category ?? current.category,
      nextTarget,
      updates.targetDate !== undefined ? updates.targetDate : current.target_date,
      nextStatus,
      goalId,
      userId
    ]
  );

  const contribs = await query<ContributionRow>(
    `SELECT id, goal_id, amount_paise, note, date
     FROM pennypilot.goal_contributions WHERE goal_id = $1 ORDER BY date DESC`,
    [goalId]
  );
  return formatGoalResponse(res.rows[0], contribs.rows);
}

export async function contributeToGoal(
  userId: string,
  goalId: string,
  input: { amount: number; note?: string; date?: Date }
) {
  const curRes = await query<GoalRow>(
    `SELECT * FROM pennypilot.financial_goals WHERE id = $1 AND user_id = $2`,
    [goalId, userId]
  );
  const current = curRes.rows[0];
  if (!current) {
    throw new ApiError(404, 'Financial goal not found', 'GOAL_NOT_FOUND');
  }

  const nextSaved = Number(current.saved_amount_paise) + input.amount;
  const target = Number(current.target_amount_paise);
  const nextStatus: GoalStatus = nextSaved >= target ? 'completed' : current.status;

  const updated = await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO pennypilot.goal_contributions (id, goal_id, user_id, amount_paise, note, date)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        crypto.randomUUID(),
        goalId,
        userId,
        input.amount,
        input.note ?? '',
        input.date ?? new Date()
      ]
    );

    const gRes = await client.query<GoalRow>(
      `UPDATE pennypilot.financial_goals
       SET saved_amount_paise = $1, status = $2, updated_at = NOW()
       WHERE id = $3 AND user_id = $4
       RETURNING *`,
      [nextSaved, nextStatus, goalId, userId]
    );
    return gRes.rows[0];
  });

  if (nextSaved >= target) {
    await createDeduplicatedNotification({
      userId,
      type: 'goal_milestone',
      title: `Goal achieved: ${updated.title}`,
      message: `You reached your ${formatINR(target)} savings target for ${updated.title}!`,
      relatedEntityId: updated.id,
      dedupKey: `goal_completed:${updated.id}`
    });
  }

  const contribs = await query<ContributionRow>(
    `SELECT id, goal_id, amount_paise, note, date
     FROM pennypilot.goal_contributions WHERE goal_id = $1 ORDER BY date DESC`,
    [goalId]
  );
  return formatGoalResponse(updated, contribs.rows);
}

export async function deleteGoal(userId: string, goalId: string): Promise<void> {
  const res = await query(
    `DELETE FROM pennypilot.financial_goals WHERE id = $1 AND user_id = $2`,
    [goalId, userId]
  );
  if ((res.rowCount ?? 0) === 0) {
    throw new ApiError(404, 'Financial goal not found', 'GOAL_NOT_FOUND');
  }
}
