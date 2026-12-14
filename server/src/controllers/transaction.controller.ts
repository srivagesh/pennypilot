import { Request, Response } from 'express';
import * as transactionService from '../services/transaction.service';
import { sendSuccess } from '../utils/ApiResponse';
import { asyncHandler } from '../utils/asyncHandler';

export const listTransactions = asyncHandler(async (req: Request, res: Response) => {
  const result = await transactionService.listTransactions(
    req.user!.objectId,
    req.query as unknown as transactionService.ListTransactionsFilter
  );
  sendSuccess(res, {
    data: result.items,
    meta: result.meta
  });
});

export const getTransaction = asyncHandler(async (req: Request, res: Response) => {
  const tx = await transactionService.getTransactionById(
    req.user!.objectId,
    req.params.id
  );
  sendSuccess(res, { data: tx });
});

export const createTransaction = asyncHandler(async (req: Request, res: Response) => {
  const tx = await transactionService.createTransaction(req.user!.objectId, req.body);
  sendSuccess(res, {
    statusCode: 201,
    message: 'Transaction added',
    data: tx
  });
});

export const updateTransaction = asyncHandler(async (req: Request, res: Response) => {
  const tx = await transactionService.updateTransaction(
    req.user!.objectId,
    req.params.id,
    req.body
  );
  sendSuccess(res, {
    message: 'Transaction updated',
    data: tx
  });
});

export const deleteTransaction = asyncHandler(async (req: Request, res: Response) => {
  await transactionService.deleteTransaction(req.user!.objectId, req.params.id);
  sendSuccess(res, {
    message: 'Transaction deleted',
    data: null
  });
});
