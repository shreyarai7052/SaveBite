/**
 * In-app notification adapter.
 * Logs outgoing messages cleanly in development; persistence is owned by the Notifications module.
 */
export function createInAppNotificationAdapter() {
  return {
    name: 'in_app',
    async send({ userId, message }) {
      if (process.env.NODE_ENV !== 'test') {
        console.log(`[Notification -> ${userId}] ${message}`);
      }
      return { delivered: true, channel: 'in_app' };
    },
  };
}
