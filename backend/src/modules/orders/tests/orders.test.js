import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { beforeEach, describe, it } from 'node:test';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../../../app.js';
import { env } from '../../../config/env.js';
import { createOrdersRouter } from '../orders.routes.js';
import { createOrdersService } from '../orders.service.js';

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

function createInMemoryOrdersRepo() {
  const orders = [];
  return {
    orders,
    async createOrder({ userId, bagId, quantity, pickupCode, expiresAt }) {
      const record = {
        id: crypto.randomUUID(),
        user_id: userId,
        bag_id: bagId,
        quantity,
        pickup_code: pickupCode,
        status: 'reserved',
        expires_at: expiresAt,
        created_at: new Date().toISOString(),
      };
      orders.push(record);
      return record;
    },
    async findById(id) {
      return orders.find((o) => o.id === id) || null;
    },
    async findByUserId(userId) {
      return orders.filter((o) => o.user_id === userId);
    },
    async findByBagIds(bagIds) {
      return orders.filter((o) => bagIds.includes(o.bag_id));
    },
    async findAll() {
      return [...orders];
    },
    async markPaidAtomic(id, nowIso) {
      const o = orders.find((x) => x.id === id);
      if (!o || o.status !== 'reserved' || new Date(o.expires_at) <= new Date(nowIso)) {
        return null;
      }
      o.status = 'paid';
      return o;
    },
    async markCollectedByCodeAtomic(bagIds, pickupCode) {
      const o = orders.find(
        (x) =>
          x.status === 'paid' &&
          x.pickup_code === pickupCode &&
          bagIds.includes(x.bag_id)
      );
      if (!o) return null;
      o.status = 'collected';
      return o;
    },
    async markRefundedAtomic(id) {
      const o = orders.find((x) => x.id === id && x.status === 'paid');
      if (!o) return null;
      o.status = 'refunded';
      return o;
    },
    async markExpiredByIdAtomic(id) {
      const o = orders.find((x) => x.id === id && x.status === 'reserved');
      if (!o) return null;
      o.status = 'expired';
      return o;
    },
    async expireOverdueReservations(nowIso) {
      const now = new Date(nowIso).getTime();
      const expired = [];
      for (const o of orders) {
        if (o.status === 'reserved' && new Date(o.expires_at).getTime() <= now) {
          o.status = 'expired';
          expired.push({ ...o });
        }
      }
      return expired;
    },
  };
}

describe('Orders module', () => {
  let now;
  let customer;
  let vendor1;
  let vendor2;
  let shop1;
  let shop2;
  let bag1;
  let bag2;
  let repo;
  let notificationsLog;
  let service;
  let app;

  beforeEach(() => {
    now = new Date('2026-12-22T18:00:00.000Z');
    customer = makeToken('customer');
    vendor1 = makeToken('vendor');
    vendor2 = makeToken('vendor');

    shop1 = { id: crypto.randomUUID(), owner_id: vendor1.id, name: 'Shop 1', address: 'A', status: 'approved' };
    shop2 = { id: crypto.randomUUID(), owner_id: vendor2.id, name: 'Shop 2', address: 'B', status: 'approved' };
    bag1 = {
      id: crypto.randomUUID(),
      shop_id: shop1.id,
      price: 150,
      original_value: 400,
      quantity_left: 2,
      pickup_start: '2026-12-22T19:00:00.000Z',
      pickup_end: '2026-12-22T21:00:00.000Z',
      safe_by: '2026-12-22T22:00:00.000Z',
      allergen_note: 'Gluten',
    };
    bag2 = { ...bag1, id: crypto.randomUUID(), shop_id: shop2.id, quantity_left: 3 };
    const bagStore = [bag1, bag2];
    const shopStore = [shop1, shop2];

    const fakeBags = {
      async reserveBagQuantity(bagId, qty) {
        const b = bagStore.find((x) => x.id === bagId);
        if (!b || b.quantity_left < qty) {
          const err = new Error('Sold out');
          err.statusCode = 409;
          err.isOperational = true;
          throw err;
        }
        b.quantity_left -= qty;
        const s = shopStore.find((x) => x.id === b.shop_id);
        return { bag: b, shop: s };
      },
      async releaseBagQuantity(bagId, qty) {
        const b = bagStore.find((x) => x.id === bagId);
        if (b) b.quantity_left += qty;
        return b;
      },
      async getBagById(id) {
        return bagStore.find((x) => x.id === id);
      },
      async getBagsByIds(ids) {
        return bagStore.filter((x) => ids.includes(x.id));
      },
      async getBagsByShopIds(shopIds) {
        return bagStore.filter((x) => shopIds.includes(x.shop_id));
      },
    };

    const fakeShops = {
      async getShopById(id) {
        return shopStore.find((x) => x.id === id);
      },
      async getShopsByOwner(ownerId) {
        return shopStore.filter((x) => x.owner_id === ownerId);
      },
      async isShopOwnedBy(shopId, ownerId) {
        return shopStore.some((x) => x.id === shopId && x.owner_id === ownerId);
      },
    };

    notificationsLog = [];
    const fakeNotifications = {
      async notifyUser(userId, message) {
        notificationsLog.push({ userId, message });
      },
    };

    repo = createInMemoryOrdersRepo();
    service = createOrdersService(repo, {
      bags: fakeBags,
      shops: fakeShops,
      notifications: fakeNotifications,
      runInTransaction: (fn) => fn(null),
      clock: () => now,
      expiryMinutes: 10,
      commissionRate: 0.1,
    });
    app = createApp({ routers: { orders: createOrdersRouter(service) } });
  });

  it('reserves atomically, hides pickup code until paid, and never oversells', async () => {
    const r1 = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ bag_id: bag1.id, quantity: 2 });

    assert.equal(r1.status, 201);
    assert.equal(r1.body.order.status, 'reserved');
    assert.equal(r1.body.order.pickup_code, null);
    assert.equal(r1.body.order.amount, 300);
    assert.equal(bag1.quantity_left, 0);

    // Oversell blocked
    const r2 = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ bag_id: bag1.id, quantity: 1 });
    assert.equal(r2.status, 409);
  });

  it('releases unpaid reservation back to stock after 10 minutes', async () => {
    await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ bag_id: bag1.id, quantity: 1 });
    assert.equal(bag1.quantity_left, 1);

    // Advance 11 minutes
    now = new Date(now.getTime() + 11 * 60 * 1000);
    const mine = await request(app)
      .get('/api/orders/me')
      .set('Authorization', `Bearer ${customer.token}`);

    assert.equal(mine.status, 200);
    assert.equal(mine.body.orders[0].status, 'expired');
    assert.equal(bag1.quantity_left, 2);
  });

  it('allows pickup code verification ONCE and ONLY at its own shop', async () => {
    const created = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ bag_id: bag1.id, quantity: 1 });

    await service.markOrderPaid(created.body.order.id);
    const rawCode = repo.orders[0].pickup_code;

    // Customer now sees 4-digit code
    const mine = await request(app)
      .get('/api/orders/me')
      .set('Authorization', `Bearer ${customer.token}`);
    assert.equal(mine.body.orders[0].pickup_code, rawCode);

    // Wrong shop cannot claim the code
    const wrongShop = await request(app)
      .post('/api/vendor/orders/verify-pickup')
      .set('Authorization', `Bearer ${vendor2.token}`)
      .send({ shop_id: shop2.id, pickup_code: rawCode });
    assert.equal(wrongShop.status, 400);

    // Right shop succeeds once
    const ok = await request(app)
      .post('/api/vendor/orders/verify-pickup')
      .set('Authorization', `Bearer ${vendor1.token}`)
      .send({ shop_id: shop1.id, pickup_code: rawCode });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.order.status, 'collected');
    assert.equal(notificationsLog.length, 1);

    // Reusing the code fails
    const reuse = await request(app)
      .post('/api/vendor/orders/verify-pickup')
      .set('Authorization', `Bearer ${vendor1.token}`)
      .send({ shop_id: shop1.id, pickup_code: rawCode });
    assert.equal(reuse.status, 400);

    // Earnings reflect collected sale minus 10% commission
    const earnings = await request(app)
      .get('/api/vendor/earnings')
      .set('Authorization', `Bearer ${vendor1.token}`);
    assert.equal(earnings.status, 200);
    assert.equal(earnings.body.earnings.collected_orders, 1);
    assert.equal(earnings.body.earnings.gross_sales, 150);
    assert.equal(earnings.body.earnings.commission, 15);
    assert.equal(earnings.body.earnings.net_earnings, 135);
  });
});
