import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { beforeEach, describe, it } from 'node:test';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../../../app.js';
import { env } from '../../../config/env.js';
import { createNotificationsRouter } from '../notifications.routes.js';
import { createNotificationsService } from '../notifications.service.js';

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

function createInMemoryNotificationsRepo() {
  const rows = [];
  return {
    rows,
    async createNotification({ userId, message }) {
      const record = {
        id: crypto.randomUUID(),
        user_id: userId,
        message,
        read_at: null,
        created_at: new Date().toISOString(),
      };
      rows.unshift(record);
      return record;
    },
    async findByUserId(userId, { unreadOnly = false } = {}) {
      return rows.filter(
        (r) => r.user_id === userId && (!unreadOnly || r.read_at === null)
      );
    },
    async findById(id) {
      return rows.find((r) => r.id === id) || null;
    },
    async markRead(id, userId) {
      const r = rows.find((x) => x.id === id && x.user_id === userId);
      if (!r) return null;
      r.read_at = r.read_at || new Date().toISOString();
      return r;
    },
    async markAllRead(userId) {
      let count = 0;
      for (const r of rows) {
        if (r.user_id === userId && r.read_at === null) {
          r.read_at = new Date().toISOString();
          count += 1;
        }
      }
      return count;
    },
  };
}

describe('Notifications module', () => {
  let sent;
  let service;
  let app;
  let user1;
  let user2;

  beforeEach(() => {
    sent = [];
    const repo = createInMemoryNotificationsRepo();
    const adapter = {
      async send(payload) {
        sent.push(payload);
        return { delivered: true };
      },
    };
    service = createNotificationsService(repo, adapter);
    app = createApp({
      routers: { notifications: createNotificationsRouter(service) },
    });
    user1 = makeToken('customer');
    user2 = makeToken('customer');
  });

  it('sends via adapter, stores notification, and enforces ownership', async () => {
    const n1 = await service.notifyUser(user1.id, 'Your pickup code is 4821.');
    await service.notifyUser(user1.id, 'Order confirmed!');
    await service.notifyUser(user2.id, 'Someone else message.');

    assert.equal(sent.length, 3);

    const list = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${user1.token}`);
    assert.equal(list.status, 200);
    assert.equal(list.body.notifications.length, 2);

    // User 2 cannot mark User 1's notification read
    const forbidden = await request(app)
      .patch(`/api/notifications/${n1.id}/read`)
      .set('Authorization', `Bearer ${user2.token}`);
    assert.equal(forbidden.status, 403);

    // User 1 marks one read
    const readOne = await request(app)
      .patch(`/api/notifications/${n1.id}/read`)
      .set('Authorization', `Bearer ${user1.token}`);
    assert.equal(readOne.status, 200);
    assert.ok(readOne.body.notification.read_at);

    const unread = await request(app)
      .get('/api/notifications?unreadOnly=true')
      .set('Authorization', `Bearer ${user1.token}`);
    assert.equal(unread.body.notifications.length, 1);

    const readAll = await request(app)
      .patch('/api/notifications/read-all')
      .set('Authorization', `Bearer ${user1.token}`);
    assert.equal(readAll.status, 200);
    assert.equal(readAll.body.updated, 1);
  });
});
