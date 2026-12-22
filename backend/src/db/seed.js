import bcrypt from 'bcryptjs';
import pool from '../config/db.js';

function hoursFromNow(h) {
  return new Date(Date.now() + h * 3600 * 1000).toISOString();
}

async function seed() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const adminHash = await bcrypt.hash('Admin@1234', 10);
    const vendorHash = await bcrypt.hash('Vendor@1234', 10);
    const customerHash = await bcrypt.hash('Customer@1234', 10);

    const users = [
      ['Platform Admin', '+919000000001', 'admin@surplusfood.in', adminHash, 'admin'],
      ['Meera Baker', '+919000000002', 'meera@bakery.in', vendorHash, 'vendor'],
      ['Ravi Cafe', '+919000000003', 'ravi@cafe.in', vendorHash, 'vendor'],
      ['Aarav Sharma', '+919000000004', 'aarav@example.in', customerHash, 'customer'],
    ];

    for (const [name, phone, email, passwordHash, role] of users) {
      await client.query(
        `INSERT INTO users (name, phone, email, password_hash, role)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (email) DO NOTHING`,
        [name, phone, email, passwordHash, role]
      );
    }

    const { rows: userRows } = await client.query(
      `SELECT id, email FROM users WHERE email = ANY($1::text[])`,
      [['meera@bakery.in', 'ravi@cafe.in', 'aarav@example.in']]
    );
    const userByEmail = new Map(userRows.map((u) => [u.email, u.id]));
    const meeraId = userByEmail.get('meera@bakery.in');
    const raviId = userByEmail.get('ravi@cafe.in');

    // Seed sample shops (idempotent check by name + owner)
    const sampleShops = [
      {
        ownerId: meeraId,
        name: 'Meera Artisan Bakery',
        address: '100 Feet Road, Indiranagar, Bengaluru',
        latitude: 12.9784,
        longitude: 77.6408,
        fssaiNumber: '11223344556677',
        status: 'approved',
      },
      {
        ownerId: raviId,
        name: 'Ravi Filter Coffee & Bakes',
        address: '80 Feet Road, Koramangala, Bengaluru',
        latitude: 12.9352,
        longitude: 77.6245,
        fssaiNumber: '22334455667788',
        status: 'pending',
      },
    ];

    const shopIds = [];
    for (const s of sampleShops) {
      const existing = await client.query(
        `SELECT id FROM shops WHERE owner_id = $1 AND name = $2`,
        [s.ownerId, s.name]
      );
      if (existing.rowCount > 0) {
        shopIds.push(existing.rows[0].id);
      } else {
        const inserted = await client.query(
          `INSERT INTO shops (owner_id, name, address, latitude, longitude, fssai_number, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           RETURNING id`,
          [s.ownerId, s.name, s.address, s.latitude, s.longitude, s.fssaiNumber, s.status]
        );
        shopIds.push(inserted.rows[0].id);
      }
    }

    // Seed sample Surprise Bags for the approved bakery if none exist yet
    const meeraShopId = shopIds[0];
    const existingBags = await client.query(
      `SELECT COUNT(*)::int AS count FROM bags WHERE shop_id = $1`,
      [meeraShopId]
    );
    if (existingBags.rows[0].count === 0) {
      await client.query(
        `INSERT INTO bags
           (shop_id, price, original_value, quantity_left, pickup_start, pickup_end, allergen_note, safe_by)
         VALUES
           ($1, 149, 420, 5, $2, $3, 'Contains gluten, dairy and butter', $4),
           ($1, 99, 280, 3, $2, $3, 'May contain sesame and nuts', $4)`,
        [meeraShopId, hoursFromNow(1), hoursFromNow(4), hoursFromNow(6)]
      );
    }

    await client.query('COMMIT');
    console.log('Seed complete. Sample accounts:');
    console.log('  Admin:    admin@surplusfood.in    / Admin@1234');
    console.log('  Vendor:   meera@bakery.in         / Vendor@1234  (approved shop with 2 active bags)');
    console.log('  Vendor:   ravi@cafe.in            / Vendor@1234  (pending shop for admin approval)');
    console.log('  Customer: aarav@example.in        / Customer@1234');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

seed().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
