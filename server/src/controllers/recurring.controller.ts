import { Request, Response } from 'express';
import * as recurringService from '../services/recurring.service';
import { sendSuccess } from '../utils/ApiResponse';
import { asyncHandler } from '../utils/asyncHandler';

export const listRecurring = asyncHandler(async (req: Request, res: Response) => {
  const items = await recurringService.listRecurringPayments(req.user!.objectId);
  sendSuccess(res, { data: items });
});

export const createRecurring = asyncHandler(async (req: Request, res: Response) => {
  const item = await recurringService.createRecurringPayment(
    req.user!.objectId,
    req.body
  );
  sendSuccess(res, {
    statusCode: 201,
    message: 'Recurring payment created',
    data: item
  });
});

export const updateRecurring = asyncHandler(async (req: Request, res: Response) => {
  const item = await recurringService.updateRecurringPayment(
    req.user!.objectId,
    req.params.id,
    req.body
  );
  sendSuccess(res, {
    message: 'Recurring payment updated',
    data: item
  });
});

export const recordPayment = asyncHandler(async (req: Request, res: Response) => {
  const result = await recurringService.recordRecurringPayment(
    req.user!.objectId,
    req.params.id,
    req.body
  );
  sendSuccess(res, {
    statusCode: 201,
    message: 'Payment recorded and next due date updated',
    data: result
  });
});

export const getRecurringHistory = asyncHandler(async (req: Request, res: Response) => {
  const history = await recurringService.getRecurringHistory(
    req.user!.objectId,
    req.params.id
  );
  sendSuccess(res, { data: history });
});

export const deleteRecurring = asyncHandler(async (req: Request, res: Response) => {
  await recurringService.deleteRecurringPayment(req.user!.objectId, req.params.id);
  sendSuccess(res, {
    message: 'Recurring payment deleted',
    data: null
  });
});
