import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { beforeEach, describe, it } from 'node:test';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../../../app.js';
import { env } from '../../../config/env.js';
import { createBagsRouter } from '../bags.routes.js';
import { createBagsService } from '../bags.service.js';

function makeToken(role, id = crypto.randomUUID()) {
  return {
    id,
    token: jwt.sign(
      { sub: id, role, email: `${role}@test.in`, name: role },
      env.jwtSecret,
      { expiresIn: '1h' }
    ),
  };
}

function createFakeShops(shops) {
  return {
    async getShopById(id) {
      const s = shops.find((x) => x.id === id);
      if (!s) {
        const err = new Error('Shop not found.');
        err.statusCode = 404;
        err.isOperational = true;
        throw err;
      }
      return s;
    },
    async getShopsByOwner(ownerId) {
      return shops.filter((x) => x.owner_id === ownerId);
    },
    async getNearbyApprovedShops() {
      return shops
        .filter((x) => x.status === 'approved')
        .map((x) => ({ ...x, distance_km: 1.2 }));
    },
  };
}

function createInMemoryBagsRepo() {
  const bags = [];
  return {
    bags,
    async createBag(data) {
      const record = {
        id: crypto.randomUUID(),
        shop_id: data.shopId,
        price: data.price,
        original_value: data.originalValue,
        quantity_left: data.quantityLeft,
        pickup_start: data.pickupStart,
        pickup_end: data.pickupEnd,
        allergen_note: data.allergenNote || '',
        safe_by: data.safeBy,
        created_at: new Date().toISOString(),
      };
      bags.push(record);
      return record;
    },
    async findById(id) {
      return bags.find((b) => b.id === id) || null;
    },
    async findByIds(ids) {
      return bags.filter((b) => ids.includes(b.id));
    },
    async findByShopIds(shopIds) {
      return bags.filter((b) => shopIds.includes(b.shop_id));
    },
    async findActiveByShopIds(shopIds, nowIso) {
      const now = new Date(nowIso).getTime();
      return bags.filter(
        (b) =>
          shopIds.includes(b.shop_id) &&
          b.quantity_left > 0 &&
          new Date(b.pickup_end).getTime() > now &&
          new Date(b.safe_by).getTime() > now
      );
    },
    async findMostRecentByShopId(shopId) {
      const matches = bags.filter((b) => b.shop_id === shopId);
      return matches[matches.length - 1] || null;
    },
    async updateBag(id, updates) {
      const b = bags.find((x) => x.id === id);
      if (!b) return null;
      if (updates.price !== undefined) b.price = updates.price;
      if (updates.originalValue !== undefined) b.original_value = updates.originalValue;
      if (updates.quantityLeft !== undefined) b.quantity_left = updates.quantityLeft;
      if (updates.pickupStart !== undefined) b.pickup_start = updates.pickupStart;
      if (updates.pickupEnd !== undefined) b.pickup_end = updates.pickupEnd;
      if (updates.allergenNote !== undefined) b.allergen_note = updates.allergenNote;
      if (updates.safeBy !== undefined) b.safe_by = updates.safeBy;
      return b;
    },
    async deleteBag(id) {
      const idx = bags.findIndex((x) => x.id === id);
      if (idx === -1) return null;
      bags.splice(idx, 1);
      return { id };
    },
    async decrementQuantityAtomic(id, quantity, nowIso) {
      const b = bags.find((x) => x.id === id);
      const now = new Date(nowIso).getTime();
      if (
        !b ||
        b.quantity_left < quantity ||
        new Date(b.pickup_end).getTime() <= now ||
        new Date(b.safe_by).getTime() <= now
      ) {
        return null;
      }
      b.quantity_left -= quantity;
      return b;
    },
    async incrementQuantity(id, quantity) {
      const b = bags.find((x) => x.id === id);
      if (!b) return null;
      b.quantity_left += quantity;
      return b;
    },
  };
}

describe('Bags module', () => {
  let vendor;
  let pendingVendor;
  let approvedShop;
  let pendingShop;
  let service;
  let app;

  const hoursFromNow = (h) => new Date(Date.now() + h * 3600 * 1000).toISOString();

  beforeEach(() => {
    vendor = makeToken('vendor');
    pendingVendor = makeToken('vendor');
    approvedShop = {
      id: crypto.randomUUID(),
      owner_id: vendor.id,
      name: 'Meera Bakery',
      address: 'Indiranagar, Bengaluru',
      latitude: 12.9784,
      longitude: 77.6408,
      status: 'approved',
    };
    pendingShop = {
      id: crypto.randomUUID(),
      owner_id: pendingVendor.id,
      name: 'Pending Cafe',
      address: 'Koramangala, Bengaluru',
      latitude: 12.9352,
      longitude: 77.6245,
      status: 'pending',
    };

    const repo = createInMemoryBagsRepo();
    const shops = createFakeShops([approvedShop, pendingShop]);
    service = createBagsService(repo, shops);
    app = createApp({ routers: { bags: createBagsRouter(service) } });
  });

  it('blocks unapproved shops from adding bags', async () => {
    const res = await request(app)
      .post('/api/vendor/bags')
      .set('Authorization', `Bearer ${pendingVendor.token}`)
      .send({
        shop_id: pendingShop.id,
        price: 120,
        original_value: 300,
        quantity_left: 5,
        pickup_start: hoursFromNow(1),
        pickup_end: hoursFromNow(3),
        safe_by: hoursFromNow(4),
      });
    assert.equal(res.status, 403);
  });

  it('hides bags after pickup_end, safe_by, or when quantity_left is 0', async () => {
    // Active bag
    const active = await request(app)
      .post('/api/vendor/bags')
      .set('Authorization', `Bearer ${vendor.token}`)
      .send({
        shop_id: approvedShop.id,
        price: 149,
        original_value: 400,
        quantity_left: 3,
        pickup_start: hoursFromNow(1),
        pickup_end: hoursFromNow(3),
        allergen_note: 'Contains gluten and dairy',
        safe_by: hoursFromNow(5),
      });
    assert.equal(active.status, 201);

    // Past pickup_end bag
    await request(app)
      .post('/api/vendor/bags')
      .set('Authorization', `Bearer ${vendor.token}`)
      .send({
        shop_id: approvedShop.id,
        price: 99,
        original_value: 250,
        quantity_left: 2,
        pickup_start: hoursFromNow(-3),
        pickup_end: hoursFromNow(-1),
        safe_by: hoursFromNow(2),
      });

    // Past safe_by bag
    await request(app)
      .post('/api/vendor/bags')
      .set('Authorization', `Bearer ${vendor.token}`)
      .send({
        shop_id: approvedShop.id,
        price: 99,
        original_value: 250,
        quantity_left: 2,
        pickup_start: hoursFromNow(-3),
        pickup_end: hoursFromNow(3),
        safe_by: hoursFromNow(-1),
      });

    // Sold-out bag
    const soldOut = await request(app)
      .post('/api/vendor/bags')
      .set('Authorization', `Bearer ${vendor.token}`)
      .send({
        shop_id: approvedShop.id,
        price: 129,
        original_value: 350,
        quantity_left: 1,
        pickup_start: hoursFromNow(1),
        pickup_end: hoursFromNow(3),
        safe_by: hoursFromNow(5),
      });
    await request(app)
      .patch(`/api/vendor/bags/${soldOut.body.bag.id}`)
      .set('Authorization', `Bearer ${vendor.token}`)
      .send({ quantity_left: 0 });

    const nearby = await request(app).get('/api/bags/nearby?lat=12.9716&lng=77.6412&radiusKm=10');
    assert.equal(nearby.status, 200);
    assert.equal(nearby.body.bags.length, 1);
    assert.equal(nearby.body.bags[0].id, active.body.bag.id);
    assert.equal(nearby.body.bags[0].allergen_note, 'Contains gluten and dairy');
  });

  it('repeats yesterday bag in one tap with future pickup window', async () => {
    await request(app)
      .post('/api/vendor/bags')
      .set('Authorization', `Bearer ${vendor.token}`)
      .send({
        shop_id: approvedShop.id,
        price: 150,
        original_value: 450,
        quantity_left: 4,
        pickup_start: hoursFromNow(-26),
        pickup_end: hoursFromNow(-24),
        allergen_note: 'May contain nuts',
        safe_by: hoursFromNow(-22),
      });

    const repeat = await request(app)
      .post('/api/vendor/bags/repeat-yesterday')
      .set('Authorization', `Bearer ${vendor.token}`)
      .send({ shop_id: approvedShop.id, quantity_left: 6 });

    assert.equal(repeat.status, 201);
    assert.equal(repeat.body.bag.price, 150);
    assert.equal(repeat.body.bag.original_value, 450);
    assert.equal(repeat.body.bag.quantity_left, 6);
    assert.equal(repeat.body.bag.allergen_note, 'May contain nuts');
    assert.ok(new Date(repeat.body.bag.pickup_end) > new Date());
  });

  it('prevents overselling via atomic decrement and restores quantity on release', async () => {
    const created = await request(app)
      .post('/api/vendor/bags')
      .set('Authorization', `Bearer ${vendor.token}`)
      .send({
        shop_id: approvedShop.id,
        price: 100,
        original_value: 250,
        quantity_left: 2,
        pickup_start: hoursFromNow(1),
        pickup_end: hoursFromNow(3),
        safe_by: hoursFromNow(5),
      });

    await service.reserveBagQuantity(created.body.bag.id, 2);
    await assert.rejects(
      () => service.reserveBagQuantity(created.body.bag.id, 1),
      (err) => err.statusCode === 409
    );

    const restored = await service.releaseBagQuantity(created.body.bag.id, 2);
    assert.equal(restored.quantity_left, 2);
  });
});
