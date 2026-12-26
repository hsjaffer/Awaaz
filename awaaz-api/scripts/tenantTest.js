// scripts/tenantTest.js - Automated 7-check tenant isolation proof (Task 3 & Task 5)
require('dotenv').config({ quiet: true });
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const request = require('supertest');
const config = require('../src/config/env');
const { connectDB } = require('../src/config/db');
const createApp = require('../src/app');
const Business = require('../src/models/Business');
const User = require('../src/models/User');
const Customer = require('../src/models/Customer');
const Invoice = require('../src/models/Invoice');
const { runWithTenant } = require('../src/tenancy/context');
const { signAccessToken } = require('../src/utils/tokens');
const { tenantKey } = require('../src/services/cache.service');

async function runChecks() {
  let mongoServer = null;
  if (process.env.USE_MEMORY_MONGO === 'true' || !process.env.MONGO_URI) {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    mongoServer = await MongoMemoryServer.create();
    await connectDB(mongoServer.getUri());
  } else {
    await connectDB(config.mongoUri);
  }

  const app = await createApp();
  let passed = 0;
  const check = async (name, fn) => {
    await fn();
    passed += 1;
    console.log(`PASS  [${passed}] ${name}`);
  };

  // Ensure clean slate from any prior run
  const oldA = await Business.findOne({ ownerPhone: '03990000001' });
  const oldB = await Business.findOne({ ownerPhone: '03990000002' });
  for (const old of [oldA, oldB].filter(Boolean)) {
    await runWithTenant(old._id.toString(), async () => {
      await Customer.deleteMany({});
      await Invoice.deleteMany({});
    });
    await Business.deleteOne({ _id: old._id });
  }
  await User.deleteOne({ phone: '03990000001' });
  await User.deleteOne({ phone: '03990000002' });

  // Setup two isolated businesses A and B
  const bizA = await Business.create({ ownerPhone: '03990000001', name: 'Shop A', language: 'ur', onboardingComplete: true });
  const bizB = await Business.create({ ownerPhone: '03990000002', name: 'Shop B', language: 'pa', onboardingComplete: true });
  const userA = await User.create({ phone: '03990000001', role: 'owner', tenantId: bizA._id.toString() });
  const userB = await User.create({ phone: '03990000002', role: 'owner', tenantId: bizB._id.toString() });
  const tokA = signAccessToken(userA);
  const tokB = signAccessToken(userB);

  let custA;
  let custB;

  await check('Query without tenant context fails closed (throws)', async () => {
    let threw = false;
    try {
      await Customer.find({});
    } catch (err) {
      threw = /No tenant context/i.test(err.message);
    }
    assert.equal(threw, true);
  });

  await check('Same customer phone allowed in two separate tenants', async () => {
    custA = await runWithTenant(bizA._id.toString(), () => Customer.create({ name: 'Ahmed A', phone: '03001119999' }));
    custB = await runWithTenant(bizB._id.toString(), () => Customer.create({ name: 'Ahmed B', phone: '03001119999' }));
    assert.notEqual(custA.tenantId, custB.tenantId);
  });

  await check('Same invoice number INV-0001 allowed in both tenants', async () => {
    await runWithTenant(bizA._id.toString(), () =>
      Invoice.create({
        invoiceNumber: 'INV-0001',
        customerId: custA._id,
        customerName: 'Ahmed A',
        customerPhone: custA.phone,
        subtotal: 5000,
        total: 5000,
      })
    );
    await runWithTenant(bizB._id.toString(), () =>
      Invoice.create({
        invoiceNumber: 'INV-0001',
        customerId: custB._id,
        customerName: 'Ahmed B',
        customerPhone: custB.phone,
        subtotal: 9000,
        total: 9000,
      })
    );
  });

  await check('Tenant A cannot see Tenant B customers via API', async () => {
    const res = await request(app).get('/api/v1/business/customers').set('Authorization', `Bearer ${tokA}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.length, 1);
    assert.equal(res.body.data[0].name, 'Ahmed A');
  });

  await check('Forged x-tenant-id header is completely ignored', async () => {
    const res = await request(app)
      .get('/api/v1/business/invoices')
      .set('Authorization', `Bearer ${tokA}`)
      .set('x-tenant-id', bizB._id.toString());
    assert.equal(res.status, 200);
    assert.equal(res.body.data[0].total, 5000);
  });

  await check('Tenant B sees ONLY its own invoices (total 9000)', async () => {
    const res = await request(app).get('/api/v1/business/invoices').set('Authorization', `Bearer ${tokB}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.length, 1);
    assert.equal(res.body.data[0].total, 9000);
  });

  await check('Redis cache keys are tenant-scoped and never collide', async () => {
    const keyA = tenantKey(bizA._id.toString(), 'dashboard:summary');
    const keyB = tenantKey(bizB._id.toString(), 'dashboard:summary');
    assert.notEqual(keyA, keyB);
    assert.ok(keyA.startsWith(`tenant:${bizA._id.toString()}:`));
  });

  // Cleanup (explicit deletes to stay compatible with mongoose sanitizeFilter)
  await Business.deleteOne({ _id: bizA._id });
  await Business.deleteOne({ _id: bizB._id });
  await User.deleteOne({ _id: userA._id });
  await User.deleteOne({ _id: userB._id });
  // Also clean up any leftover test tenants from prior interrupted runs
  await Business.deleteOne({ ownerPhone: '03990000001' });
  await Business.deleteOne({ ownerPhone: '03990000002' });
  await runWithTenant(bizA._id.toString(), async () => {
    await Customer.deleteMany({});
    await Invoice.deleteMany({});
  });
  await runWithTenant(bizB._id.toString(), async () => {
    await Customer.deleteMany({});
    await Invoice.deleteMany({});
  });

  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
  console.log(`\nALL ${passed} TENANT ISOLATION CHECKS PASSED!`);
}

runChecks().catch((err) => {
  console.error('Tenant test failed:', err);
  process.exit(1);
});
