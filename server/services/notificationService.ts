import { db } from "../db.ts";

/**
 * Returns the 20 most recent notifications for the authenticated user.
 */
export function listUserNotifications(userId: number) {
  return db
    .prepare("SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 20")
    .all(userId);
}

/**
 * Marks all unread notifications as read for the authenticated user.
 */
export function markUserNotificationsRead(userId: number): void {
  db.prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ?").run(userId);
}
