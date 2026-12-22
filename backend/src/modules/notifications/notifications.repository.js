import { query } from '../../config/db.js';

const NOTIFICATION_COLUMNS = 'id, user_id, message, read_at, created_at';

export async function createNotification({ userId, message }, client) {
  const { rows } = await query(
    `INSERT INTO notifications (user_id, message)
     VALUES ($1, $2)
     RETURNING ${NOTIFICATION_COLUMNS}`,
    [userId, message],
    client
  );
  return rows[0];
}

export async function findByUserId(userId, { unreadOnly = false } = {}, client) {
  const sql = unreadOnly
    ? `SELECT ${NOTIFICATION_COLUMNS}
       FROM notifications
       WHERE user_id = $1 AND read_at IS NULL
       ORDER BY created_at DESC`
    : `SELECT ${NOTIFICATION_COLUMNS}
       FROM notifications
       WHERE user_id = $1
       ORDER BY created_at DESC`;

  const { rows } = await query(sql, [userId], client);
  return rows;
}

export async function findById(id, client) {
  const { rows } = await query(
    `SELECT ${NOTIFICATION_COLUMNS}
     FROM notifications
     WHERE id = $1`,
    [id],
    client
  );
  return rows[0] || null;
}

export async function markRead(id, userId, client) {
  const { rows } = await query(
    `UPDATE notifications
     SET read_at = COALESCE(read_at, NOW())
     WHERE id = $1 AND user_id = $2
     RETURNING ${NOTIFICATION_COLUMNS}`,
    [id, userId],
    client
  );
  return rows[0] || null;
}

export async function markAllRead(userId, client) {
  const { rowCount } = await query(
    `UPDATE notifications
     SET read_at = NOW()
     WHERE user_id = $1 AND read_at IS NULL`,
    [userId],
    client
  );
  return rowCount;
}
