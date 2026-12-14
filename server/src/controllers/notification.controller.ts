import { Request, Response } from 'express';
import * as notificationService from '../services/notification.service';
import { sendSuccess } from '../utils/ApiResponse';
import { asyncHandler } from '../utils/asyncHandler';

export const listNotifications = asyncHandler(async (req: Request, res: Response) => {
  const data = await notificationService.listNotifications(req.user!.objectId);
  sendSuccess(res, { data });
});

export const markRead = asyncHandler(async (req: Request, res: Response) => {
  const item = await notificationService.markNotificationRead(
    req.user!.objectId,
    req.params.id
  );
  sendSuccess(res, { data: item });
});

export const markAllRead = asyncHandler(async (req: Request, res: Response) => {
  const result = await notificationService.markAllNotificationsRead(req.user!.objectId);
  sendSuccess(res, {
    message: 'All notifications marked as read',
    data: result
  });
});
