import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { describe, it, beforeEach } from 'node:test';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../../../app.js';
import { env } from '../../../config/env.js';
import { createAuthRouter } from '../auth.routes.js';
import { createAuthService } from '../auth.service.js';

function createInMemoryAuthRepo() {
  const users = [];

  return {
    users,
    async findByEmail(email) {
      return users.find((u) => u.email === email) || null;
    },
    async findByPhone(phone) {
      const found = users.find((u) => u.phone === phone);
      if (!found) return null;
      const { password_hash: _p, ...safe } = found;
      return safe;
    },
    async findById(id) {
      const found = users.find((u) => u.id === id);
      if (!found) return null;
      const { password_hash: _p, ...safe } = found;
      return safe;
    },
    async createUser({ name, phone, email, passwordHash, role }) {
      const record = {
        id: crypto.randomUUID(),
        name,
        phone,
        email,
        password_hash: passwordHash,
        role,
        created_at: new Date().toISOString(),
      };
      users.push(record);
      const { password_hash: _p, ...safe } = record;
      return safe;
    },
    async updateUser(id, { name, phone }) {
      const found = users.find((u) => u.id === id);
      if (!found) return null;
      if (name !== undefined) found.name = name;
      if (phone !== undefined) found.phone = phone;
      const { password_hash: _p, ...safe } = found;
      return safe;
    },
    async listUsers() {
      return users.map(({ password_hash: _p, ...safe }) => safe);
    },
  };
}

describe('Auth module', () => {
  let repo;
  let service;
  let app;

  beforeEach(() => {
    repo = createInMemoryAuthRepo();
    service = createAuthService(repo);
    app = createApp({ routers: { auth: createAuthRouter(service) } });
  });

  it('registers a customer, hashes password, normalizes phone, and returns JWT', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Aarav Sharma',
      phone: '9876543210',
      email: 'AARAV@Example.IN',
      password: 'Password123',
      role: 'customer',
    });

    assert.equal(res.status, 201);
    assert.ok(res.body.token);
    assert.equal(res.body.user.email, 'aarav@example.in');
    assert.equal(res.body.user.phone, '+919876543210');
    assert.equal(res.body.user.role, 'customer');
    assert.equal(res.body.user.password_hash, undefined);

    // Ensure password is stored hashed, never plaintext
    const stored = repo.users[0];
    assert.notEqual(stored.password_hash, 'Password123');
    assert.equal(await bcrypt.compare('Password123', stored.password_hash), true);
  });

  it('rejects self-registration as admin', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Sneaky User',
      phone: '9876543211',
      email: 'sneaky@example.in',
      password: 'Password123',
      role: 'admin',
    });

    assert.equal(res.status, 400);
    assert.equal(repo.users.length, 0);
  });

  it('rejects invalid Indian phone number and short password', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Test User',
      phone: '12345',
      email: 'test@example.in',
      password: '123',
    });

    assert.equal(res.status, 400);
    assert.ok(Array.isArray(res.body.details));
    assert.ok(res.body.details.length >= 2);
  });

  it('rejects duplicate email or phone', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Meera Baker',
      phone: '9876543212',
      email: 'meera@bakery.in',
      password: 'Password123',
      role: 'vendor',
    });

    const dupEmail = await request(app).post('/api/auth/register').send({
      name: 'Meera Copy',
      phone: '9876543213',
      email: 'meera@bakery.in',
      password: 'Password123',
      role: 'vendor',
    });
    assert.equal(dupEmail.status, 409);

    const dupPhone = await request(app).post('/api/auth/register').send({
      name: 'Meera Copy 2',
      phone: '+919876543212',
      email: 'meera2@bakery.in',
      password: 'Password123',
      role: 'vendor',
    });
    assert.equal(dupPhone.status, 409);
  });

  it('logs in with valid credentials and rejects wrong password', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Ravi Cafe',
      phone: '9876543214',
      email: 'ravi@cafe.in',
      password: 'CorrectPassword',
      role: 'vendor',
    });

    const bad = await request(app).post('/api/auth/login').send({
      email: 'ravi@cafe.in',
      password: 'WrongPassword',
    });
    assert.equal(bad.status, 401);

    const ok = await request(app).post('/api/auth/login').send({
      email: 'ravi@cafe.in',
      password: 'CorrectPassword',
    });
    assert.equal(ok.status, 200);
    assert.ok(ok.body.token);
    assert.equal(ok.body.user.role, 'vendor');
    assert.equal(ok.body.user.password_hash, undefined);
  });

  it('protects /api/auth/me and allows profile updates', async () => {
    const noToken = await request(app).get('/api/auth/me');
    assert.equal(noToken.status, 401);

    const badToken = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer not-a-real-token');
    assert.equal(badToken.status, 401);

    const reg = await request(app).post('/api/auth/register').send({
      name: 'Priya Nair',
      phone: '9876543215',
      email: 'priya@example.in',
      password: 'Password123',
    });

    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${reg.body.token}`);
    assert.equal(me.status, 200);
    assert.equal(me.body.user.name, 'Priya Nair');

    const patch = await request(app)
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${reg.body.token}`)
      .send({ name: 'Priya K Nair', phone: '9876543219' });
    assert.equal(patch.status, 200);
    assert.equal(patch.body.user.name, 'Priya K Nair');
    assert.equal(patch.body.user.phone, '+919876543219');
  });

  it('enforces admin role on /api/admin/users', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      name: 'Normal Customer',
      phone: '9876543216',
      email: 'cust@example.in',
      password: 'Password123',
      role: 'customer',
    });

    const forbidden = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${reg.body.token}`);
    assert.equal(forbidden.status, 403);

    // Seed an admin user directly into repo
    const adminHash = await bcrypt.hash('AdminPass123', 10);
    const adminId = crypto.randomUUID();
    repo.users.push({
      id: adminId,
      name: 'Platform Admin',
      phone: '+919000000001',
      email: 'admin@surplusfood.in',
      password_hash: adminHash,
      role: 'admin',
      created_at: new Date().toISOString(),
    });
    const adminToken = jwt.sign(
      { sub: adminId, role: 'admin', email: 'admin@surplusfood.in', name: 'Platform Admin' },
      env.jwtSecret,
      { expiresIn: '1h' }
    );

    const allowed = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(allowed.status, 200);
    assert.equal(allowed.body.users.length, 2);
    assert.ok(allowed.body.users.every((u) => u.password_hash === undefined));
  });
});
