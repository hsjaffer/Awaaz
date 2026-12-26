// src/services/cache.service.js - Redis cache-aside with tenant-scoped keys, SCAN invalidation & Mongo fallback (Lab 8 & Task 4)
const { getRedisClient, isRedisReady } = require('../config/redis');
const config = require('../config/env');
const { cacheOps } = require('../monitoring/metrics');

const memoryStats = { hits: 0, misses: 0, errors: 0 };

function tenantKey(tenantId, key) {
  return `tenant:${tenantId}:${key}`;
}

async function cachedWithMeta(tenantId, key, loader, ttlSeconds = config.cacheTtlSeconds) {
  const fullKey = tenantKey(tenantId, key);
  const redis = getRedisClient();
  const start = process.hrtime.bigint();

  if (redis && isRedisReady()) {
    try {
      const hit = await Promise.race([
        redis.get(fullKey),
        new Promise((_, reject) => setTimeout(() => reject(new Error('redis timeout')), 200)),
      ]);
      if (hit) {
        memoryStats.hits += 1;
        cacheOps.inc({ result: 'hit' });
        const durationMs = Number((Number(process.hrtime.bigint() - start) / 1e6).toFixed(2));
        return { value: JSON.parse(hit), source: 'cache', durationMs };
      }
      memoryStats.misses += 1;
      cacheOps.inc({ result: 'miss' });
    } catch {
      memoryStats.errors += 1;
      cacheOps.inc({ result: 'error' });
    }
  } else {
    memoryStats.misses += 1;
  }

  const value = await loader();
  const durationMs = Number((Number(process.hrtime.bigint() - start) / 1e6).toFixed(2));

  if (redis && isRedisReady()) {
    redis.set(fullKey, JSON.stringify(value), { EX: ttlSeconds }).catch(() => {});
  }

  return { value, source: 'db', durationMs };
}

async function invalidateTenantKey(tenantId, key) {
  const redis = getRedisClient();
  if (!redis || !isRedisReady()) return;
  await redis.del(tenantKey(tenantId, key)).catch(() => {});
}

// Uses SCAN (never blocking KEYS *) to invalidate tenant cache patterns
async function invalidateTenantPattern(tenantId, pattern = '*') {
  const redis = getRedisClient();
  if (!redis || !isRedisReady()) return;
  const fullPattern = tenantKey(tenantId, pattern);
  try {
    for await (const k of redis.scanIterator({ MATCH: fullPattern, COUNT: 100 })) {
      const batch = Array.isArray(k) ? k : [k];
      if (batch.length) await redis.del(batch);
    }
  } catch {
    // Graceful degradation if Redis drops during invalidation
  }
}

function getCacheStats() {
  return { ...memoryStats, redisReady: isRedisReady() };
}

module.exports = {
  tenantKey,
  cachedWithMeta,
  invalidateTenantKey,
  invalidateTenantPattern,
  getCacheStats,
};
