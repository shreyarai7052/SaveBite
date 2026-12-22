import { query } from '../../config/db.js';

const SHOP_COLUMNS =
  'id, owner_id, name, address, latitude, longitude, fssai_number, status, created_at';

export async function createShop(
  { ownerId, name, address, latitude, longitude, fssaiNumber },
  client
) {
  const { rows } = await query(
    `INSERT INTO shops (owner_id, name, address, latitude, longitude, fssai_number, status)
     VALUES ($1, $2, $3, $4, $5, $6, 'pending')
     RETURNING ${SHOP_COLUMNS}`,
    [ownerId, name, address, latitude, longitude, fssaiNumber],
    client
  );
  return rows[0];
}

export async function findById(id, client) {
  const { rows } = await query(
    `SELECT ${SHOP_COLUMNS}
     FROM shops
     WHERE id = $1`,
    [id],
    client
  );
  return rows[0] || null;
}

export async function findByOwnerId(ownerId, client) {
  const { rows } = await query(
    `SELECT ${SHOP_COLUMNS}
     FROM shops
     WHERE owner_id = $1
     ORDER BY created_at DESC`,
    [ownerId],
    client
  );
  return rows;
}

export async function findAll({ status } = {}, client) {
  if (status) {
    const { rows } = await query(
      `SELECT ${SHOP_COLUMNS}
       FROM shops
       WHERE status = $1
       ORDER BY created_at DESC`,
      [status],
      client
    );
    return rows;
  }

  const { rows } = await query(
    `SELECT ${SHOP_COLUMNS}
     FROM shops
     ORDER BY created_at DESC`,
    [],
    client
  );
  return rows;
}

export async function findApproved(client) {
  const { rows } = await query(
    `SELECT ${SHOP_COLUMNS}
     FROM shops
     WHERE status = 'approved'
     ORDER BY created_at DESC`,
    [],
    client
  );
  return rows;
}

export async function findApprovedByIds(ids, client) {
  if (!ids.length) return [];
  const { rows } = await query(
    `SELECT ${SHOP_COLUMNS}
     FROM shops
     WHERE id = ANY($1::uuid[]) AND status = 'approved'`,
    [ids],
    client
  );
  return rows;
}

export async function updateShop(id, updates, client) {
  const map = {
    name: 'name',
    address: 'address',
    latitude: 'latitude',
    longitude: 'longitude',
    fssaiNumber: 'fssai_number',
    status: 'status',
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
    `UPDATE shops
     SET ${fields.join(', ')}
     WHERE id = $${params.length}
     RETURNING ${SHOP_COLUMNS}`,
    params,
    client
  );
  return rows[0] || null;
}
