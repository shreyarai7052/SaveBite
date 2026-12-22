import { query } from '../../config/db.js';

const SAFE_COLUMNS = 'id, name, phone, email, role, created_at';

export async function findByEmail(email, client) {
  const { rows } = await query(
    `SELECT id, name, phone, email, password_hash, role, created_at
     FROM users
     WHERE email = $1`,
    [email],
    client
  );
  return rows[0] || null;
}

export async function findByPhone(phone, client) {
  const { rows } = await query(
    `SELECT ${SAFE_COLUMNS}
     FROM users
     WHERE phone = $1`,
    [phone],
    client
  );
  return rows[0] || null;
}

export async function findById(id, client) {
  const { rows } = await query(
    `SELECT ${SAFE_COLUMNS}
     FROM users
     WHERE id = $1`,
    [id],
    client
  );
  return rows[0] || null;
}

export async function createUser({ name, phone, email, passwordHash, role }, client) {
  const { rows } = await query(
    `INSERT INTO users (name, phone, email, password_hash, role)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING ${SAFE_COLUMNS}`,
    [name, phone, email, passwordHash, role],
    client
  );
  return rows[0];
}

export async function updateUser(id, { name, phone }, client) {
  const fields = [];
  const params = [];

  if (name !== undefined) {
    params.push(name);
    fields.push(`name = $${params.length}`);
  }
  if (phone !== undefined) {
    params.push(phone);
    fields.push(`phone = $${params.length}`);
  }

  params.push(id);
  const { rows } = await query(
    `UPDATE users
     SET ${fields.join(', ')}
     WHERE id = $${params.length}
     RETURNING ${SAFE_COLUMNS}`,
    params,
    client
  );
  return rows[0] || null;
}

export async function listUsers(client) {
  const { rows } = await query(
    `SELECT ${SAFE_COLUMNS}
     FROM users
     ORDER BY created_at DESC`,
    [],
    client
  );
  return rows;
}
