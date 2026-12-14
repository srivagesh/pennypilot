import { Request, Response } from 'express';
import { TransactionType } from '../models/Transaction';
import * as importExportService from '../services/importExport.service';
import { ApiError } from '../utils/ApiError';
import { sendSuccess } from '../utils/ApiResponse';
import { asyncHandler } from '../utils/asyncHandler';

export const previewCsv = asyncHandler(async (req: Request, res: Response) => {
  if (!req.file) {
    throw new ApiError(400, 'Please upload a CSV file under field "file"', 'FILE_REQUIRED');
  }
  const preview = await importExportService.previewCsvTransactions(
    req.user!.objectId,
    req.file.buffer
  );
  sendSuccess(res, { data: preview });
});

export const commitCsv = asyncHandler(async (req: Request, res: Response) => {
  const result = await importExportService.commitCsvTransactions(
    req.user!.objectId,
    req.body.rows,
    req.body.skipDuplicates
  );
  sendSuccess(res, {
    statusCode: 201,
    message: `Imported ${result.importedCount} transaction(s)`,
    data: result
  });
});

export const exportTransactionsCsv = asyncHandler(async (req: Request, res: Response) => {
  const csv = await importExportService.exportTransactionsCsv(req.user!.objectId, {
    startDate: req.query.startDate as Date | undefined,
    endDate: req.query.endDate as Date | undefined,
    type: req.query.type as TransactionType | undefined
  });

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    'attachment; filename="pennypilot-transactions.csv"'
  );
  res.status(200).send(csv);
});

export const exportReportCsv = asyncHandler(async (req: Request, res: Response) => {
  const month = req.query.month ? Number(req.query.month) : undefined;
  const year = req.query.year ? Number(req.query.year) : undefined;

  const csv = await importExportService.exportFinancialReportCsv(
    req.user!.objectId,
    month,
    year
  );

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    'attachment; filename="pennypilot-financial-report.csv"'
  );
  res.status(200).send(csv);
});
