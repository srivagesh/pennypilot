import mongoose from 'mongoose';
import { Notification, NotificationType } from '../models/Notification';
import { ApiError } from '../utils/ApiError';

export async function createDeduplicatedNotification(input: {
  userId: mongoose.Types.ObjectId;
  type: NotificationType;
  title: string;
  message: string;
  relatedEntityId?: mongoose.Types.ObjectId | null;
  dedupKey?: string;
}) {
  if (input.dedupKey) {
    const existing = await Notification.findOne({
      userId: input.userId,
      dedupKey: input.dedupKey
    });
    if (existing) return existing;
  }

  return Notification.create({
    userId: input.userId,
    type: input.type,
    title: input.title,
    message: input.message,
    relatedEntityId: input.relatedEntityId ?? null,
    dedupKey: input.dedupKey ?? null
  });
}

export async function listNotifications(
  userId: mongoose.Types.ObjectId,
  limit = 30
) {
  const [items, unreadCount] = await Promise.all([
    Notification.find({ userId }).sort({ createdAt: -1 }).limit(limit),
    Notification.countDocuments({ userId, isRead: false })
  ]);

  return { items, unreadCount };
}

export async function markNotificationRead(
  userId: mongoose.Types.ObjectId,
  notificationId: string
) {
  const item = await Notification.findOneAndUpdate(
    { _id: notificationId, userId },
    { $set: { isRead: true } },
    { new: true }
  );
  if (!item) {
    throw new ApiError(404, 'Notification not found', 'NOTIFICATION_NOT_FOUND');
  }
  return item;
}

export async function markAllNotificationsRead(userId: mongoose.Types.ObjectId) {
  const result = await Notification.updateMany(
    { userId, isRead: false },
    { $set: { isRead: true } }
  );
  return { modifiedCount: result.modifiedCount };
}
