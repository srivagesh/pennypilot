import mongoose from 'mongoose';
import {
  FinancialGoal,
  GoalCategory,
  GoalStatus,
  IFinancialGoal
} from '../models/FinancialGoal';
import { ApiError } from '../utils/ApiError';
import { calculateRatePercent, formatINR } from '../utils/money';
import { createDeduplicatedNotification } from './notification.service';

export function formatGoalResponse(goal: IFinancialGoal) {
  const remainingPaise = Math.max(0, goal.targetAmountPaise - goal.savedAmountPaise);
  const progressPercent = Math.min(
    100,
    calculateRatePercent(goal.savedAmountPaise, goal.targetAmountPaise)
  );

  return {
    id: goal._id.toString(),
    title: goal.title,
    category: goal.category,
    targetAmountPaise: goal.targetAmountPaise,
    savedAmountPaise: goal.savedAmountPaise,
    remainingPaise,
    progressPercent,
    targetDate: goal.targetDate,
    status: goal.status,
    contributions: [...goal.contributions]
      .sort((a, b) => b.date.getTime() - a.date.getTime())
      .map((c) => ({
        id: c._id?.toString(),
        amountPaise: c.amountPaise,
        note: c.note,
        date: c.date
      })),
    createdAt: goal.createdAt,
    updatedAt: goal.updatedAt
  };
}

export async function listGoals(userId: mongoose.Types.ObjectId) {
  const goals = await FinancialGoal.find({ userId }).sort({ createdAt: -1 });
  return goals.map(formatGoalResponse);
}

export async function createGoal(
  userId: mongoose.Types.ObjectId,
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

  const contributions =
    savedAmountPaise > 0
      ? [{ amountPaise: savedAmountPaise, note: 'Initial savings', date: new Date() }]
      : [];

  const goal = await FinancialGoal.create({
    userId,
    title: input.title,
    category: input.category,
    targetAmountPaise: input.targetAmount,
    savedAmountPaise,
    targetDate: input.targetDate ?? null,
    status,
    contributions
  });

  if (status === 'completed') {
    await createDeduplicatedNotification({
      userId,
      type: 'goal_milestone',
      title: `Goal achieved: ${goal.title}`,
      message: `Congratulations! You reached your ${formatINR(goal.targetAmountPaise)} goal for ${goal.title}.`,
      relatedEntityId: goal._id,
      dedupKey: `goal_completed:${goal._id}`
    });
  }

  return formatGoalResponse(goal);
}

export async function updateGoal(
  userId: mongoose.Types.ObjectId,
  goalId: string,
  updates: {
    title?: string;
    category?: GoalCategory;
    targetAmount?: number;
    targetDate?: Date | null;
    status?: GoalStatus;
  }
) {
  const goal = await FinancialGoal.findOne({ _id: goalId, userId });
  if (!goal) {
    throw new ApiError(404, 'Financial goal not found', 'GOAL_NOT_FOUND');
  }

  if (updates.title !== undefined) goal.title = updates.title;
  if (updates.category !== undefined) goal.category = updates.category;
  if (updates.targetAmount !== undefined) goal.targetAmountPaise = updates.targetAmount;
  if (updates.targetDate !== undefined) goal.targetDate = updates.targetDate;
  if (updates.status !== undefined) goal.status = updates.status;

  if (goal.savedAmountPaise >= goal.targetAmountPaise && goal.status !== 'paused') {
    goal.status = 'completed';
  } else if (
    goal.savedAmountPaise < goal.targetAmountPaise &&
    goal.status === 'completed'
  ) {
    goal.status = 'active';
  }

  await goal.save();
  return formatGoalResponse(goal);
}

export async function contributeToGoal(
  userId: mongoose.Types.ObjectId,
  goalId: string,
  input: { amount: number; note?: string; date?: Date }
) {
  const goal = await FinancialGoal.findOne({ _id: goalId, userId });
  if (!goal) {
    throw new ApiError(404, 'Financial goal not found', 'GOAL_NOT_FOUND');
  }

  goal.savedAmountPaise += input.amount;
  goal.contributions.push({
    amountPaise: input.amount,
    note: input.note ?? '',
    date: input.date ?? new Date()
  });

  if (goal.savedAmountPaise >= goal.targetAmountPaise) {
    goal.status = 'completed';
    await createDeduplicatedNotification({
      userId,
      type: 'goal_milestone',
      title: `Goal achieved: ${goal.title}`,
      message: `You reached your ${formatINR(goal.targetAmountPaise)} savings target for ${goal.title}!`,
      relatedEntityId: goal._id,
      dedupKey: `goal_completed:${goal._id}`
    });
  }

  await goal.save();
  return formatGoalResponse(goal);
}

export async function deleteGoal(
  userId: mongoose.Types.ObjectId,
  goalId: string
): Promise<void> {
  const goal = await FinancialGoal.findOneAndDelete({ _id: goalId, userId });
  if (!goal) {
    throw new ApiError(404, 'Financial goal not found', 'GOAL_NOT_FOUND');
  }
}
