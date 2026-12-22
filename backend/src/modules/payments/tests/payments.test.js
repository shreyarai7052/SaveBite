import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { beforeEach, describe, it } from 'node:test';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createMockPaymentAdapter } from '../../../adapters/payment/mockPaymentAdapter.js';
import { createApp } from '../../../app.js';
import { env } from '../../../config/env.js';
import { createPaymentsRouter } from '../payments.routes.js';
import { createPaymentsService } from '../payments.service.js';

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

function createInMemoryPaymentsRepo() {
  const rows = [];
  return {
    rows,
    async upsertPayment({ orderId, providerRef, amount, commission, status = 'created' }) {
      const existing = rows.find((r) => r.order_id === orderId);
      if (existing) {
        if (!['created', 'failed'].includes(existing.status)) return null;
        existing.provider_ref = providerRef;
        existing.amount = amount;
        existing.commission = commission;
        existing.status = status;
        return existing;
      }
      const record = {
        id: crypto.randomUUID(),
        order_id: orderId,
        provider_ref: providerRef,
        amount,
        commission,
        status,
        created_at: new Date().toISOString(),
      };
      rows.push(record);
      return record;
    },
    async findByOrderId(orderId) {
      return rows.find((r) => r.order_id === orderId) || null;
    },
    async markPaid(orderId, providerRef) {
      const r = rows.find((x) => x.order_id === orderId && x.status === 'created');
      if (!r) return null;
      r.status = 'paid';
      r.provider_ref = providerRef;
      return r;
    },
    async markFailed(orderId) {
      const r = rows.find((x) => x.order_id === orderId && x.status === 'created');
      if (!r) return null;
      r.status = 'failed';
      return r;
    },
    async markRefunded(orderId) {
      const r = rows.find((x) => x.order_id === orderId && x.status === 'paid');
      if (!r) return null;
      r.status = 'refunded';
      return r;
    },
    async findAll() {
      return [...rows];
    },
  };
}

describe('Payments module', () => {
  let customer;
  let vendor;
  let admin;
  let order;
  let bag;
  let shop;
  let adapter;
  let notifications;
  let app;

  beforeEach(() => {
    customer = makeToken('customer');
    vendor = makeToken('vendor');
    admin = makeToken('admin');
    shop = { id: crypto.randomUUID(), owner_id: vendor.id, name: 'Meera Bakery' };
    bag = { id: crypto.randomUUID(), shop_id: shop.id, price: 200, quantity_left: 2 };
    order = {
      id: crypto.randomUUID(),
      user_id: customer.id,
      bag_id: bag.id,
      quantity: 1,
      pickup_code: '4821',
      status: 'reserved',
      expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    };

    const fakeOrders = {
      async getOrderForPayment(id) {
        if (id !== order.id) throw new Error('Not found');
        return { order, bag, shop, amount: 200 };
      },
      async markOrderPaid() {
        order.status = 'paid';
        return order;
      },
      async markOrderRefunded() {
        order.status = 'refunded';
        return order;
      },
      async expireStaleReservations() {
        return { expiredCount: 0 };
      },
    };

    const fakeBags = {
      async releaseBagQuantity(_bagId, qty) {
        bag.quantity_left += qty;
        return bag;
      },
    };

    notifications = [];
    const fakeNotifications = {
      async notifyUser(userId, message) {
        notifications.push({ userId, message });
      },
    };

    adapter = createMockPaymentAdapter({ secret: 'test-razorpay-secret' });
    const repo = createInMemoryPaymentsRepo();
    const service = createPaymentsService(repo, {
      orders: fakeOrders,
      bags: fakeBags,
      notifications: fakeNotifications,
      adapter,
      runInTransaction: (fn) => fn(null),
      commissionRate: 0.1,
    });
    app = createApp({ routers: { payments: createPaymentsRouter(service) } });
  });

  it('rejects tampered Razorpay signatures', async () => {
    const intent = await request(app)
      .post('/api/payments/create')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ order_id: order.id });

    assert.equal(intent.status, 201);
    assert.equal(intent.body.payment.commission, 20);

    const bad = await request(app)
      .post('/api/payments/verify')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({
        order_id: order.id,
        provider_order_id: intent.body.checkout.providerOrderId,
        payment_id: 'pay_mock_123',
        signature: 'forged-signature',
      });
    assert.equal(bad.status, 400);
    assert.equal(order.status, 'reserved');
  });

  it('verifies valid signature, notifies customer and vendor, refunds and reports commission', async () => {
    const intent = await request(app)
      .post('/api/payments/create')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ order_id: order.id });

    const paymentId = 'pay_mock_valid';
    const signature = adapter.signForTest({
      providerOrderId: intent.body.checkout.providerOrderId,
      paymentId,
    });

    const verified = await request(app)
      .post('/api/payments/verify')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({
        order_id: order.id,
        provider_order_id: intent.body.checkout.providerOrderId,
        payment_id: paymentId,
        signature,
      });

    assert.equal(verified.status, 200);
    assert.equal(verified.body.order.status, 'paid');
    assert.equal(verified.body.payment.status, 'paid');
    assert.equal(notifications.length, 2);

    const reportBefore = await request(app)
      .get('/api/admin/payments/commission-report')
      .set('Authorization', `Bearer ${admin.token}`);
    assert.equal(reportBefore.status, 200);
    assert.equal(reportBefore.body.summary.gross_revenue, 200);
    assert.equal(reportBefore.body.summary.total_commission, 20);
    assert.equal(reportBefore.body.summary.vendor_payout, 180);

    // Admin refunds
    const refunded = await request(app)
      .post(`/api/admin/payments/${order.id}/refund`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ reason: 'Shop ran out of pastries' });

    assert.equal(refunded.status, 200);
    assert.equal(refunded.body.order.status, 'refunded');
    assert.equal(refunded.body.payment.status, 'refunded');
    assert.equal(bag.quantity_left, 3);
    assert.equal(notifications.length, 3);
  });
});
