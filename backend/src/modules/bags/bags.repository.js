import { query } from '../../config/db.js';

const BAG_COLUMNS =
  'id, shop_id, price, original_value, quantity_left, pickup_start, pickup_end, allergen_note, safe_by, created_at';

export async function createBag(data, client) {
  const { rows } = await query(
    `INSERT INTO bags
       (shop_id, price, original_value, quantity_left, pickup_start, pickup_end, allergen_note, safe_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING ${BAG_COLUMNS}`,
    [
      data.shopId,
      data.price,
      data.originalValue,
      data.quantityLeft,
      data.pickupStart,
      data.pickupEnd,
      data.allergenNote || '',
      data.safeBy,
    ],
    client
  );
  return rows[0];
}

export async function findById(id, client) {
  const { rows } = await query(
    `SELECT ${BAG_COLUMNS}
     FROM bags
     WHERE id = $1`,
    [id],
    client
  );
  return rows[0] || null;
}

export async function findByIds(ids, client) {
  if (!ids.length) return [];
  const { rows } = await query(
    `SELECT ${BAG_COLUMNS}
     FROM bags
     WHERE id = ANY($1::uuid[])`,
    [ids],
    client
  );
  return rows;
}

export async function findByShopIds(shopIds, client) {
  if (!shopIds.length) return [];
  const { rows } = await query(
    `SELECT ${BAG_COLUMNS}
     FROM bags
     WHERE shop_id = ANY($1::uuid[])
     ORDER BY pickup_start DESC, created_at DESC`,
    [shopIds],
    client
  );
  return rows;
}

export async function findActiveByShopIds(shopIds, nowIso, client) {
  if (!shopIds.length) return [];
  const { rows } = await query(
    `SELECT ${BAG_COLUMNS}
     FROM bags
     WHERE shop_id = ANY($1::uuid[])
       AND quantity_left > 0
       AND pickup_end > $2
       AND safe_by > $2
     ORDER BY pickup_start ASC`,
    [shopIds, nowIso],
    client
  );
  return rows;
}

export async function findMostRecentByShopId(shopId, client) {
  const { rows } = await query(
    `SELECT ${BAG_COLUMNS}
     FROM bags
     WHERE shop_id = $1
     ORDER BY created_at DESC
     LIMIT 1`,
    [shopId],
    client
  );
  return rows[0] || null;
}

export async function updateBag(id, updates, client) {
  const map = {
    price: 'price',
    originalValue: 'original_value',
    quantityLeft: 'quantity_left',
    pickupStart: 'pickup_start',
    pickupEnd: 'pickup_end',
    allergenNote: 'allergen_note',
    safeBy: 'safe_by',
  };

  const fields = [];
  const params = [];

  for (const [key, col] of Object.entries(map)) {
    if (updates[key] !== undefined) {
      params.push(updates[key]);
      fields.push(`${col} = $${params.length}`);
    }
  }

  if (!fields.length) return findById(id, client);

  params.push(id);
  const { rows } = await query(
    `UPDATE bags
     SET ${fields.join(', ')}
     WHERE id = $${params.length}
     RETURNING ${BAG_COLUMNS}`,
    params,
    client
  );
  return rows[0] || null;
}

export async function deleteBag(id, client) {
  const { rows } = await query(
    `DELETE FROM bags
     WHERE id = $1
     RETURNING id`,
    [id],
    client
  );
  return rows[0] || null;
}

/**
 * Atomically decrement quantity_left inside a transaction (prevents overselling).
 * Also verifies the bag is still within pickup_end and safe_by windows.
 */
export async function decrementQuantityAtomic(id, quantity, nowIso, client) {
  const { rows } = await query(
    `UPDATE bags
     SET quantity_left = quantity_left - $2
     WHERE id = $1
       AND quantity_left >= $2
       AND pickup_end > $3
       AND safe_by > $3
     RETURNING ${BAG_COLUMNS}`,
    [id, quantity, nowIso],
    client
  );
  return rows[0] || null;
}

export async function incrementQuantity(id, quantity, client) {
  const { rows } = await query(
    `UPDATE bags
     SET quantity_left = quantity_left + $2
     WHERE id = $1
     RETURNING ${BAG_COLUMNS}`,
    [id, quantity],
    client
  );
  return rows[0] || null;
}
