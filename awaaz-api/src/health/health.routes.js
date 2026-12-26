// src/health/health.routes.js - Liveness & readiness probes (Lab 15)
const express = require('express');
const mongoose = require('mongoose');
const { getRedisClient, isRedisReady } = require('../config/redis');
const state = require('./state');

const router = express.Router();

function withTimeout(promise, ms, name) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${name} timed out after ${ms} ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function checkMongo() {
  const start = Date.now();
  try {
    if (mongoose.connection.readyState !== 1) throw new Error('disconnected');
    await withTimeout(mongoose.connection.db.admin().ping(), 1000, 'mongo');
    return { status: 'up', latencyMs: Date.now() - start };
  } catch (err) {
    return { status: 'down', latencyMs: Date.now() - start, error: err.message };
  }
}

async function checkRedis() {
  const start = Date.now();
  try {
    const client = getRedisClient();
    if (!client || !isRedisReady()) return { status: 'down', latencyMs: 0, error: 'not connected' };
    await withTimeout(client.ping(), 1000, 'redis');
    return { status: 'up', latencyMs: Date.now() - start };
  } catch (err) {
    return { status: 'down', latencyMs: Date.now() - start, error: err.message };
  }
}

// Liveness: only checks if Node process is alive
router.get('/live', (_req, res) => {
  res.set('Cache-Control', 'no-store').json({
    status: 'alive',
    uptimeSec: Math.round(process.uptime()),
  });
});

// Readiness: MongoDB is required; Redis is optional (degraded, not unavailable!)
router.get('/ready', async (_req, res) => {
  res.set('Cache-Control', 'no-store');
  if (state.shuttingDown) {
    return res.status(503).json({ status: 'shutting_down' });
  }
  const [mongo, redis] = await Promise.all([checkMongo(), checkRedis()]);
  const status = mongo.status === 'down' ? 'unavailable' : redis.status === 'down' ? 'degraded' : 'ready';
  res.status(status === 'unavailable' ? 503 : 200).json({
    status,
    uptimeSec: Math.round(process.uptime()),
    checks: { mongo, redis },
  });
});

module.exports = router;
