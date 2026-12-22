import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { beforeEach, describe, it } from 'node:test';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../../../app.js';
import { env } from '../../../config/env.js';
import { createShopsRouter } from '../shops.routes.js';
import { createShopsService } from '../shops.service.js';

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

function createInMemoryShopsRepo() {
  const shops = [];
  return {
    shops,
    async createShop({ ownerId, name, address, latitude, longitude, fssaiNumber }) {
      const record = {
        id: crypto.randomUUID(),
        owner_id: ownerId,
        name,
        address,
        latitude,
        longitude,
        fssai_number: fssaiNumber,
        status: 'pending',
        created_at: new Date().toISOString(),
      };
      shops.push(record);
      return record;
    },
    async findById(id) {
      return shops.find((s) => s.id === id) || null;
    },
    async findByOwnerId(ownerId) {
      return shops.filter((s) => s.owner_id === ownerId);
    },
    async findAll({ status } = {}) {
      return status ? shops.filter((s) => s.status === status) : [...shops];
    },
    async findApproved() {
      return shops.filter((s) => s.status === 'approved');
    },
    async findApprovedByIds(ids) {
      return shops.filter((s) => ids.includes(s.id) && s.status === 'approved');
    },
    async updateShop(id, updates) {
      const shop = shops.find((s) => s.id === id);
      if (!shop) return null;
      if (updates.name !== undefined) shop.name = updates.name;
      if (updates.address !== undefined) shop.address = updates.address;
      if (updates.latitude !== undefined) shop.latitude = updates.latitude;
      if (updates.longitude !== undefined) shop.longitude = updates.longitude;
      if (updates.fssaiNumber !== undefined) shop.fssai_number = updates.fssaiNumber;
      if (updates.status !== undefined) shop.status = updates.status;
      return shop;
    },
  };
}

describe('Shops module', () => {
  let app;
  let vendor1;
  let vendor2;
  let customer;
  let admin;

  beforeEach(() => {
    const repo = createInMemoryShopsRepo();
    const service = createShopsService(repo);
    app = createApp({ routers: { shops: createShopsRouter(service) } });
    vendor1 = makeToken('vendor');
    vendor2 = makeToken('vendor');
    customer = makeToken('customer');
    admin = makeToken('admin');
  });

  it('allows vendor to register a shop starting as pending', async () => {
    const res = await request(app)
      .post('/api/shops')
      .set('Authorization', `Bearer ${vendor1.token}`)
      .send({
        name: 'Meera Bakery',
        address: '12 MG Road, Indiranagar, Bengaluru',
        latitude: 12.9716,
        longitude: 77.6412,
        fssai_number: '11223344556677',
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.shop.status, 'pending');
    assert.equal(res.body.shop.owner_id, vendor1.id);
  });

  it('rejects customer registering a shop and invalid FSSAI numbers', async () => {
    const forbidden = await request(app)
      .post('/api/shops')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({
        name: 'Bad Shop',
        address: '12 MG Road, Bengaluru',
        latitude: 12.97,
        longitude: 77.59,
        fssai_number: '11223344556677',
      });
    assert.equal(forbidden.status, 403);

    const badFssai = await request(app)
      .post('/api/shops')
      .set('Authorization', `Bearer ${vendor1.token}`)
      .send({
        name: 'Short FSSAI Shop',
        address: '12 MG Road, Bengaluru',
        latitude: 12.97,
        longitude: 77.59,
        fssai_number: '12345',
      });
    assert.equal(badFssai.status, 400);
  });

  it('prevents one vendor from editing another vendor shop', async () => {
    const created = await request(app)
      .post('/api/shops')
      .set('Authorization', `Bearer ${vendor1.token}`)
      .send({
        name: 'Meera Bakery',
        address: '12 MG Road, Indiranagar, Bengaluru',
        latitude: 12.9716,
        longitude: 77.6412,
        fssai_number: '11223344556677',
      });

    const edit = await request(app)
      .patch(`/api/shops/${created.body.shop.id}`)
      .set('Authorization', `Bearer ${vendor2.token}`)
      .send({ name: 'Hijacked Bakery' });
    assert.equal(edit.status, 403);

    const ownEdit = await request(app)
      .patch(`/api/shops/${created.body.shop.id}`)
      .set('Authorization', `Bearer ${vendor1.token}`)
      .send({ name: 'Meera Artisan Bakery' });
    assert.equal(ownEdit.status, 200);
    assert.equal(ownEdit.body.shop.name, 'Meera Artisan Bakery');
  });

  it('requires admin approval before shop appears in nearby search', async () => {
    const nearShop = await request(app)
      .post('/api/shops')
      .set('Authorization', `Bearer ${vendor1.token}`)
      .send({
        name: 'Near Bakery',
        address: 'Indiranagar, Bengaluru',
        latitude: 12.9784,
        longitude: 77.6408,
        fssai_number: '11223344556677',
      });

    const farShop = await request(app)
      .post('/api/shops')
      .set('Authorization', `Bearer ${vendor2.token}`)
      .send({
        name: 'Far Cafe',
        address: 'Mysuru Road, Mysuru',
        latitude: 12.2958,
        longitude: 76.6394,
        fssai_number: '99887766554433',
      });

    // Neither visible while pending
    const before = await request(app).get('/api/shops/nearby?lat=12.9716&lng=77.6412&radiusKm=10');
    assert.equal(before.status, 200);
    assert.equal(before.body.shops.length, 0);

    // Vendor cannot self-approve
    const selfApprove = await request(app)
      .patch(`/api/admin/shops/${nearShop.body.shop.id}/status`)
      .set('Authorization', `Bearer ${vendor1.token}`)
      .send({ status: 'approved' });
    assert.equal(selfApprove.status, 403);

    // Admin approves both
    await request(app)
      .patch(`/api/admin/shops/${nearShop.body.shop.id}/status`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'approved' });
    await request(app)
      .patch(`/api/admin/shops/${farShop.body.shop.id}/status`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ status: 'approved' });

    const after = await request(app).get('/api/shops/nearby?lat=12.9716&lng=77.6412&radiusKm=10');
    assert.equal(after.status, 200);
    assert.equal(after.body.shops.length, 1);
    assert.equal(after.body.shops[0].name, 'Near Bakery');
    assert.ok(typeof after.body.shops[0].distance_km === 'number');
  });
});
