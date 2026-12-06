// Мок-сервис уведомлений (Should FE-06). Имитирует GET /api/notifications
// и POST /api/notifications/:id/acknowledge («Принял меры»), сливаясь в хранилище.
import { acknowledgeNotification, listNotifications } from '../store/mockDb.ts';
import type { NotificationItem } from '../types.ts';

// GET /api/notifications
export async function getNotifications(): Promise<NotificationItem[]> {
  return listNotifications();
}
// POST /api/notifications/:id/acknowledge
export async function acknowledge(id: string): Promise<NotificationItem[]> {
  acknowledgeNotification(id);
  return listNotifications();
}
