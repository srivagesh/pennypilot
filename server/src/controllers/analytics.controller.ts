import { Request, Response } from 'express';
import * as analyticsService from '../services/analytics.service';
import * as forecastService from '../services/forecast.service';
import { sendSuccess } from '../utils/ApiResponse';
import { asyncHandler } from '../utils/asyncHandler';

export const getDashboard = asyncHandler(async (req: Request, res: Response) => {
  const month = req.query.month ? Number(req.query.month) : undefined;
  const year = req.query.year ? Number(req.query.year) : undefined;
  const summary = await analyticsService.getDashboardSummary(
    req.user!.objectId,
    month,
    year
  );
  sendSuccess(res, { data: summary });
});

export const getReports = asyncHandler(async (req: Request, res: Response) => {
  const period =
    (req.query.period as 'weekly' | 'monthly' | 'yearly') || 'monthly';
  const month = req.query.month ? Number(req.query.month) : undefined;
  const year = req.query.year ? Number(req.query.year) : undefined;
  const reports = await analyticsService.getAnalyticsReports(
    req.user!.objectId,
    period,
    month,
    year
  );
  sendSuccess(res, { data: reports });
});

export const getCashflowForecast = asyncHandler(async (req: Request, res: Response) => {
  const forecast = await forecastService.getCashflowForecast(req.user!.objectId);
  sendSuccess(res, { data: forecast });
});
