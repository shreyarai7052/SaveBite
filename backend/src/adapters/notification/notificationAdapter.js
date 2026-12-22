/**
 * Notification Adapter contract.
 * Replace or extend this with SMS / WhatsApp / Email providers without touching services.
 */
export function assertNotificationAdapter(adapter) {
  if (!adapter || typeof adapter.send !== 'function') {
    throw new Error('Notification adapter must implement send({ userId, message }).');
  }
  return adapter;
}
