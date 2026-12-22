import { query } from '../../config/db.js';

const ORDER_COLUMNS =
  'id, user_id, bag_id, quantity, pickup_code, status, expires_at, created_at';

export async function createOrder(
  { userId, bagId, quantity, pickupCode, expiresAt },
  client
) {
  const { rows } = await query(
    `INSERT INTO orders (user_id, bag_id, quantity, pickup_code, status, expires_at)
     VALUES ($1, $2, $3, $4, 'reserved', $5)
     RETURNING ${ORDER_COLUMNS}`,
    [userId, bagId, quantity, pickupCode, expiresAt],
    client
  );
  return rows[0];
}

export async function findById(id, client) {
  const { rows } = await query(
    `SELECT ${ORDER_COLUMNS}
     FROM orders
     WHERE id = $1`,
    [id],
    client
  );
  return rows[0] || null;
}

export async function findByUserId(userId, client) {
  const { rows } = await query(
    `SELECT ${ORDER_COLUMNS}
     FROM orders
     WHERE user_id = $1
     ORDER BY created_at DESC`,
    [userId],
    client
  );
  return rows;
}

export async function findByBagIds(bagIds, client) {
  if (!bagIds.length) return [];
  const { rows } = await query(
    `SELECT ${ORDER_COLUMNS}
     FROM orders
     WHERE bag_id = ANY($1::uuid[])
     ORDER BY created_at DESC`,
    [bagIds],
    client
  );
  return rows;
}

export async function findAll(client) {
  const { rows } = await query(
    `SELECT ${ORDER_COLUMNS}
     FROM orders
     ORDER BY created_at DESC`,
    [],
    client
  );
  return rows;
}

/**
 * Mark an order as paid only if it is currently reserved and not expired.
 */
export async function markPaidAtomic(id, nowIso, client) {
  const { rows } = await query(
    `UPDATE orders
     SET status = 'paid'
     WHERE id = $1
       AND status = 'reserved'
       AND expires_at > $2
     RETURNING ${ORDER_COLUMNS}`,
    [id, nowIso],
    client
  );
  return rows[0] || null;
}

/**
 * Atomically claim a pickup code for a specific shop's bags.
 * Guarantees a 4-digit pickup code works ONCE and ONLY at its own shop.
 */
export async function markCollectedByCodeAtomic(bagIds, pickupCode, client) {
  if (!bagIds.length) return null;
  const { rows } = await query(
    `UPDATE orders
     SET status = 'collected'
     WHERE status = 'paid'
       AND pickup_code = $1
       AND bag_id = ANY($2::uuid[])
     RETURNING ${ORDER_COLUMNS}`,
    [pickupCode, bagIds],
    client
  );
  return rows[0] || null;
}

/**
 * Atomically transition a paid order to refunded.
 */
export async function markRefundedAtomic(id, client) {
  const { rows } = await query(
    `UPDATE orders
     SET status = 'refunded'
     WHERE id = $1
       AND status IN ('paid')
     RETURNING ${ORDER_COLUMNS}`,
    [id],
    client
  );
  return rows[0] || null;
}

/**
 * Atomically transition a reserved order to expired (used for cancellation/cleanup).
 */
export async function markExpiredByIdAtomic(id, client) {
  const { rows } = await query(
    `UPDATE orders
     SET status = 'expired'
     WHERE id = $1
       AND status = 'reserved'
     RETURNING ${ORDER_COLUMNS}`,
    [id],
    client
  );
  return rows[0] || null;
}

/**
 * Expire all unpaid reservations past expires_at and return them so callers can release stock.
 */
export async function expireOverdueReservations(nowIso, client) {
  const { rows } = await query(
    `UPDATE orders
     SET status = 'expired'
     WHERE status = 'reserved'
       AND expires_at <= $1
     RETURNING ${ORDER_COLUMNS}`,
    [nowIso],
    client
  );
  return rows;
}
