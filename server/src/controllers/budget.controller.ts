import { Request, Response } from 'express';
import * as budgetService from '../services/budget.service';
import { sendSuccess } from '../utils/ApiResponse';
import { asyncHandler } from '../utils/asyncHandler';

export const listBudgets = asyncHandler(async (req: Request, res: Response) => {
  const month = req.query.month ? Number(req.query.month) : undefined;
  const year = req.query.year ? Number(req.query.year) : undefined;
  const budgets = await budgetService.listBudgetsWithStats(
    req.user!.objectId,
    month,
    year
  );
  sendSuccess(res, { data: budgets });
});

export const createBudget = asyncHandler(async (req: Request, res: Response) => {
  const budget = await budgetService.createBudget(req.user!.objectId, req.body);
  sendSuccess(res, {
    statusCode: 201,
    message: 'Budget created',
    data: budget
  });
});

export const updateBudget = asyncHandler(async (req: Request, res: Response) => {
  const budget = await budgetService.updateBudget(
    req.user!.objectId,
    req.params.id,
    req.body
  );
  sendSuccess(res, {
    message: 'Budget updated',
    data: budget
  });
});

export const deleteBudget = asyncHandler(async (req: Request, res: Response) => {
  await budgetService.deleteBudget(req.user!.objectId, req.params.id);
  sendSuccess(res, {
    message: 'Budget deleted',
    data: null
  });
});
