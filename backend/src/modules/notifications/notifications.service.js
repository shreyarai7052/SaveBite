import { createInAppNotificationAdapter } from '../../adapters/notification/inAppAdapter.js';
import { assertNotificationAdapter } from '../../adapters/notification/notificationAdapter.js';
import { AppError } from '../../middleware/errorHandler.js';
import * as defaultRepo from './notifications.repository.js';

export function createNotificationsService(
  repo = defaultRepo,
  adapter = createInAppNotificationAdapter()
) {
  assertNotificationAdapter(adapter);

  async function notifyUser(userId, message, client) {
    const saved = await repo.createNotification({ userId, message }, client);
    // Fire adapter dispatch without breaking DB write if external channel lags
    try {
      await adapter.send({ userId, message });
    } catch (err) {
      console.error('[NotificationAdapterError]', err.message);
    }
    return saved;
  }

  async function listMyNotifications(userId, { unreadOnly = false } = {}) {
    return repo.findByUserId(userId, { unreadOnly });
  }

  async function markNotificationRead(id, userId) {
    const existing = await repo.findById(id);
    if (!existing) {
      throw new AppError(404, 'Notification not found.');
    }
    if (existing.user_id !== userId) {
      throw new AppError(403, 'You can only update your own notifications.');
    }
    return repo.markRead(id, userId);
  }

  async function markAllNotificationsRead(userId) {
    const updatedCount = await repo.markAllRead(userId);
    return { updated: updatedCount };
  }

  return {
    notifyUser,
    listMyNotifications,
    markNotificationRead,
    markAllNotificationsRead,
  };
}

export const notificationsService = createNotificationsService();
export const {
  notifyUser,
  listMyNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} = notificationsService;
