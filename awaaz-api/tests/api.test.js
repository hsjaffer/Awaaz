// tests/api.test.js - Supertest API matrix covering OTP login, onboarding, all actions, confirmation & RBAC (Task 5)
process.env.NODE_ENV = 'test';
process.env.KAFKA_ENABLED = 'false';

const request = require('supertest');
const mongoose = require('mongoose');
const { connectDB } = require('../src/config/db');
const createApp = require('../src/app');

let mongod = null;
let app;
let ownerToken;
let customerToken;
let commandId;

beforeAll(async () => {
  if (process.env.USE_MEMORY_MONGO === 'true') {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    mongod = await MongoMemoryServer.create();
    await connectDB(mongod.getUri());
  } else {
    const uri = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/awaaz_test';
    await connectDB(uri);
    await mongoose.connection.dropDatabase();
  }
  app = await createApp();
});

afterAll(async () => {
  if (!mongod && mongoose.connection.readyState === 1) {
    await mongoose.connection.dropDatabase();
  }
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

describe('Health & Auth (OTP + Onboarding + JWT)', () => {
  test('GET /health/live returns alive', async () => {
    const res = await request(app).get('/health/live');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('alive');
  });

  test('Owner requests OTP, verifies and completes onboarding', async () => {
    const reqOtp = await request(app)
      .post('/api/v1/auth/otp/request')
      .send({ phone: '03001112222', role: 'owner' });
    expect(reqOtp.status).toBe(200);
    expect(reqOtp.body.data.devOtp).toMatch(/^\d{6}$/);

    // Invalid OTP fails with 401
    const badVerify = await request(app)
      .post('/api/v1/auth/otp/verify')
      .send({ phone: '03001112222', code: '000000', role: 'owner' });
    expect(badVerify.status).toBe(401);

    const verify = await request(app)
      .post('/api/v1/auth/otp/verify')
      .send({ phone: '03001112222', code: reqOtp.body.data.devOtp, role: 'owner' });
    expect(verify.status).toBe(200);
    expect(verify.body.data.accessToken).toBeTruthy();
    expect(verify.body.data.isNewUser).toBe(true);
    ownerToken = verify.body.data.accessToken;

    const onboard = await request(app)
      .post('/api/v1/auth/onboarding')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ language: 'pa', businessName: 'Riaz Sewing Center' });
    expect(onboard.status).toBe(200);
    expect(onboard.body.data.business.onboardingComplete).toBe(true);
    ownerToken = onboard.body.data.accessToken;
  });

  test('Protected route rejects missing token with 401', async () => {
    const res = await request(app).get('/api/v1/business/summary');
    expect(res.status).toBe(401);
  });
});

describe('Voice Pipeline + Confirmation + Full Action Catalogue', () => {
  test('POST /business/customers creates Ahmed', async () => {
    const res = await request(app)
      .post('/api/v1/business/customers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Ahmed', phone: '03001234567' });
    expect(res.status).toBe(201);
    expect(res.body.data.name).toBe('Ahmed');
  });

  test('Voice command parses invoice and waits for confirmation (does NOT auto-execute)', async () => {
    const res = await request(app)
      .post('/api/v1/voice/commands')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ mockTranscript: 'Send an invoice of Rs. 5,000 to Ahmed for sewing machine', language: 'pa' });
    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('ready_to_confirm');
    commandId = res.body.data.id;

    // Verify no invoice exists yet before confirmation!
    const invBefore = await request(app)
      .get('/api/v1/business/invoices')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(invBefore.body.data).toHaveLength(0);
  });

  test('Confirming command creates invoice INV-0001 and notifies customer', async () => {
    const res = await request(app)
      .post(`/api/v1/voice/commands/${commandId}/confirm`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({});
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('done');

    const invAfter = await request(app)
      .get('/api/v1/business/invoices')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(invAfter.body.data).toHaveLength(1);
    expect(invAfter.body.data[0].invoiceNumber).toBe('INV-0001');
    expect(invAfter.body.data[0].status).toBe('unpaid');

    const history = await request(app)
      .get('/api/v1/voice/commands?limit=20')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(history.status).toBe(200);
    expect(history.body.data.length).toBeGreaterThanOrEqual(1);
  });

  test('Payment command updates invoice status from unpaid -> partly_paid', async () => {
    const cmd = await request(app)
      .post('/api/v1/voice/commands')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ mockTranscript: 'Ahmed paid Rs. 2,000 today', language: 'ur' });
    expect(cmd.body.data.status).toBe('ready_to_confirm');

    const conf = await request(app)
      .post(`/api/v1/voice/commands/${cmd.body.data.id}/confirm`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({});
    expect(conf.status).toBe(200);

    const inv = await request(app)
      .get('/api/v1/business/invoices')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(inv.body.data[0].status).toBe('partly_paid');
    expect(inv.body.data[0].paidAmount).toBe(2000);
  });

  test('Stock command creates/updates product', async () => {
    const cmd = await request(app)
      .post('/api/v1/voice/commands')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ mockTranscript: 'Add 50 packets of tea at Rs. 400 each', language: 'ur' });
    await request(app)
      .post(`/api/v1/voice/commands/${cmd.body.data.id}/confirm`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({});

    const products = await request(app)
      .get('/api/v1/business/products')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(products.body.data[0].stock).toBe(50);
    expect(products.body.data[0].price).toBe(400);
  });

  test('Spelling variant "Ahmad" matches customer "Ahmed"', async () => {
    const cmd = await request(app)
      .post('/api/v1/voice/commands')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ mockTranscript: 'Ahmad paid Rs. 500 today', language: 'ur' });
    expect(cmd.body.data.status).toBe('ready_to_confirm');
    expect(cmd.body.data.ambiguityOptions).toHaveLength(0);
    expect(cmd.body.data.actions[0].customerName).toBe('Ahmed');

    // Cancel so we don't change customer balance for subsequent assertion
    await request(app)
      .post(`/api/v1/voice/commands/${cmd.body.data.id}/cancel`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({});
  });

  test('PATCH /auth/language persists owner language choice', async () => {
    const res = await request(app)
      .patch('/api/v1/auth/language')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ language: 'ur' });
    expect(res.status).toBe(200);
    expect(res.body.data.user.language).toBe('ur');
    expect(res.body.data.business.language).toBe('ur');
    ownerToken = res.body.data.accessToken;
  });

  test('Unsupported voice request is marked unsupported and logged honestly', async () => {
    const cmd = await request(app)
      .post('/api/v1/voice/commands')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ mockTranscript: 'Book me a flight to Dubai', language: 'ur' });
    expect(cmd.status).toBe(201);
    expect(cmd.body.data.status).toBe('unsupported');
  });

  test('Customer logs in with phone OTP and sees their invoice & notification', async () => {
    const otpReq = await request(app)
      .post('/api/v1/auth/otp/request')
      .send({ phone: '03001234567', role: 'customer' });
    const verify = await request(app)
      .post('/api/v1/auth/otp/verify')
      .send({ phone: '03001234567', code: otpReq.body.data.devOtp, role: 'customer' });
    customerToken = verify.body.data.accessToken;

    // RBAC: Customer CANNOT access owner routes (403)
    const forbidden = await request(app)
      .get('/api/v1/business/summary')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(forbidden.status).toBe(403);

    const overview = await request(app)
      .get('/api/v1/customer/overview')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(overview.status).toBe(200);
    expect(overview.body.data.invoices).toHaveLength(1);
    expect(overview.body.data.notifications.length).toBeGreaterThanOrEqual(2);
    expect(overview.body.data.totalDue).toBe(3000);
  });
});
