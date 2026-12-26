// scripts/explain.js - MongoDB EXPLAIN evidence for indexed invoice query (Lab 8B & Task 4)
require('dotenv').config({ quiet: true });
const mongoose = require('mongoose');
const { connectDB } = require('../src/config/db');
const Invoice = require('../src/models/Invoice');
const { runWithTenant } = require('../src/tenancy/context');

(async () => {
  let mongod = null;
  if (process.env.USE_MEMORY_MONGO === 'true') {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    mongod = await MongoMemoryServer.create();
    await connectDB(mongod.getUri());
  } else {
    await connectDB(process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/awaaz_explain_tmp');
    await mongoose.connection.dropDatabase();
  }

  const tenantId = new mongoose.Types.ObjectId().toString();
  const docs = [];
  for (let i = 1; i <= 2000; i += 1) {
    docs.push({
      tenantId,
      invoiceNumber: `INV-${String(i).padStart(4, '0')}`,
      customerId: new mongoose.Types.ObjectId(),
      customerName: `Customer ${i % 20}`,
      customerPhone: `0300${String(1000000 + i)}`,
      subtotal: 1000 + i,
      total: 1000 + i,
      paidAmount: 0,
      status: i % 3 === 0 ? 'paid' : 'unpaid',
      issuedAt: new Date(Date.now() - i * 60000),
    });
  }
  await Invoice.collection.insertMany(docs);
  await Invoice.syncIndexes();

  await runWithTenant(tenantId, async () => {
    const plan = await Invoice.find({ tenantId }).sort({ issuedAt: -1 }).limit(20).explain('executionStats');
    const s = plan.executionStats;
    const findIxScan = (node) => {
      if (!node) return null;
      if (node.stage === 'IXSCAN') return node;
      return findIxScan(node.inputStage) || (node.inputStages || []).map(findIxScan).find(Boolean) || null;
    };
    const ix = findIxScan(plan.queryPlanner?.winningPlan);
    console.log('Query: Invoice.find({ tenantId }).sort({ issuedAt: -1 }).limit(20)');
    console.log({
      winningStage: plan.queryPlanner?.winningPlan?.stage || s.executionStages?.stage,
      scanStage: ix?.stage || 'COLLSCAN',
      indexName: ix?.indexName,
      totalDocsExamined: s.totalDocsExamined,
      nReturned: s.nReturned,
      executionTimeMillis: s.executionTimeMillis,
    });
  });

  if (!mongod) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
