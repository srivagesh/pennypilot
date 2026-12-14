import { Request, Response } from 'express';
import * as goalService from '../services/goal.service';
import { sendSuccess } from '../utils/ApiResponse';
import { asyncHandler } from '../utils/asyncHandler';

export const listGoals = asyncHandler(async (req: Request, res: Response) => {
  const goals = await goalService.listGoals(req.user!.objectId);
  sendSuccess(res, { data: goals });
});

export const createGoal = asyncHandler(async (req: Request, res: Response) => {
  const goal = await goalService.createGoal(req.user!.objectId, req.body);
  sendSuccess(res, {
    statusCode: 201,
    message: 'Financial goal created',
    data: goal
  });
});

export const updateGoal = asyncHandler(async (req: Request, res: Response) => {
  const goal = await goalService.updateGoal(
    req.user!.objectId,
    req.params.id,
    req.body
  );
  sendSuccess(res, {
    message: 'Financial goal updated',
    data: goal
  });
});

export const contributeGoal = asyncHandler(async (req: Request, res: Response) => {
  const goal = await goalService.contributeToGoal(
    req.user!.objectId,
    req.params.id,
    req.body
  );
  sendSuccess(res, {
    message: 'Contribution recorded',
    data: goal
  });
});

export const deleteGoal = asyncHandler(async (req: Request, res: Response) => {
  await goalService.deleteGoal(req.user!.objectId, req.params.id);
  sendSuccess(res, {
    message: 'Financial goal deleted',
    data: null
  });
});
