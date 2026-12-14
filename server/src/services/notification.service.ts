import crypto from 'crypto';
import { query } from '../config/db';
import { NotificationType } from '../types/domain';
import { ApiError } from '../utils/ApiError';

interface NotificationRow {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  message: string;
  is_read: boolean;
  related_entity_id: string | null;
  dedup_key: string | null;
  created_at: Date;
}

function formatNotification(row: NotificationRow) {
  return {
    _id: row.id,
    id: row.id,
    userId: row.user_id,
    type: row.type,
    title: row.title,
    message: row.message,
    isRead: row.is_read,
    relatedEntityId: row.related_entity_id,
    createdAt: row.created_at
  };
}

export async function createDeduplicatedNotification(input: {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  relatedEntityId?: string | null;
  dedupKey?: string;
}) {
  if (input.dedupKey) {
    const existing = await query<NotificationRow>(
      `SELECT * FROM pennypilot.notifications WHERE user_id = $1 AND dedup_key = $2 LIMIT 1`,
      [input.userId, input.dedupKey]
    );
    if (existing.rows[0]) return formatNotification(existing.rows[0]);
  }

  const res = await query<NotificationRow>(
    `INSERT INTO pennypilot.notifications
       (id, user_id, type, title, message, related_entity_id, dedup_key)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [
      crypto.randomUUID(),
      input.userId,
      input.type,
      input.title,
      input.message,
      input.relatedEntityId ?? null,
      input.dedupKey ?? null
    ]
  );

  return formatNotification(res.rows[0]);
}

export async function listNotifications(userId: string, limit = 30) {
  const [itemsRes, unreadRes] = await Promise.all([
    query<NotificationRow>(
      `SELECT * FROM pennypilot.notifications
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT $2`,
      [userId, limit]
    ),
    query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM pennypilot.notifications
       WHERE user_id = $1 AND is_read = false`,
      [userId]
    )
  ]);

  return {
    items: itemsRes.rows.map(formatNotification),
    unreadCount: Number(unreadRes.rows[0]?.count || '0')
  };
}

export async function markNotificationRead(userId: string, notificationId: string) {
  const res = await query<NotificationRow>(
    `UPDATE pennypilot.notifications
     SET is_read = true, updated_at = NOW()
     WHERE id = $1 AND user_id = $2
     RETURNING *`,
    [notificationId, userId]
  );
  if (!res.rows[0]) {
    throw new ApiError(404, 'Notification not found', 'NOTIFICATION_NOT_FOUND');
  }
  return formatNotification(res.rows[0]);
}

export async function markAllNotificationsRead(userId: string) {
  const res = await query(
    `UPDATE pennypilot.notifications
     SET is_read = true, updated_at = NOW()
     WHERE user_id = $1 AND is_read = false`,
    [userId]
  );
  return { modifiedCount: res.rowCount ?? 0 };
}
