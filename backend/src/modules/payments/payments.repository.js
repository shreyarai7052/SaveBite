import { query } from '../../config/db.js';

const PAYMENT_COLUMNS =
  'id, order_id, provider_ref, amount, commission, status, created_at';

export async function upsertPayment(
  { orderId, providerRef, amount, commission, status = 'created' },
  client
) {
  const { rows } = await query(
    `INSERT INTO payments (order_id, provider_ref, amount, commission, status)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (order_id) DO UPDATE
       SET provider_ref = EXCLUDED.provider_ref,
           amount = EXCLUDED.amount,
           commission = EXCLUDED.commission,
           status = EXCLUDED.status
     WHERE payments.status IN ('created', 'failed')
     RETURNING ${PAYMENT_COLUMNS}`,
    [orderId, providerRef, amount, commission, status],
    client
  );
  return rows[0] || null;
}

export async function findByOrderId(orderId, client) {
  const { rows } = await query(
    `SELECT ${PAYMENT_COLUMNS}
     FROM payments
     WHERE order_id = $1`,
    [orderId],
    client
  );
  return rows[0] || null;
}

export async function markPaid(orderId, providerRef, client) {
  const { rows } = await query(
    `UPDATE payments
     SET status = 'paid', provider_ref = $2
     WHERE order_id = $1 AND status = 'created'
     RETURNING ${PAYMENT_COLUMNS}`,
    [orderId, providerRef],
    client
  );
  return rows[0] || null;
}

export async function markFailed(orderId, client) {
  const { rows } = await query(
    `UPDATE payments
     SET status = 'failed'
     WHERE order_id = $1 AND status = 'created'
     RETURNING ${PAYMENT_COLUMNS}`,
    [orderId],
    client
  );
  return rows[0] || null;
}

export async function markRefunded(orderId, client) {
  const { rows } = await query(
    `UPDATE payments
     SET status = 'refunded'
     WHERE order_id = $1 AND status = 'paid'
     RETURNING ${PAYMENT_COLUMNS}`,
    [orderId],
    client
  );
  return rows[0] || null;
}

export async function findAll(client) {
  const { rows } = await query(
    `SELECT ${PAYMENT_COLUMNS}
     FROM payments
     ORDER BY created_at DESC`,
    [],
    client
  );
  return rows;
}
