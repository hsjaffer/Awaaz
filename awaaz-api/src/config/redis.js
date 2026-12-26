// src/config/redis.js - Optional Redis client with fast-fail when Redis is down (Lab 8 & 15)
const { createClient } = require('redis');
const config = require('./env');
const { logger } = require('../utils/logger');

let client = null;
let connected = false;

function getRedisClient() {
  if (config.isTest) return null;
  if (client) return client;

  client = createClient({
    url: config.redisUrl,
    disableOfflineQueue: true, // Fail fast when Redis is down instead of hanging requests
    socket: {
      reconnectStrategy: (retries) => {
        if (retries > 3) return false; // Don't spam logs when Redis is not started
        return Math.min(retries * 500, 2000);
      },
    },
  });

  client.on('ready', () => {
    connected = true;
    logger.info('Redis connected');
  });
  client.on('end', () => {
    connected = false;
  });
  client.on('error', (err) => {
    connected = false;
    logger.warn({ err: err.message }, 'Redis unavailable - falling back to MongoDB');
  });

  client.connect().catch(() => {
    connected = false;
  });

  return client;
}

function isRedisReady() {
  return Boolean(client && connected && client.isOpen);
}

async function closeRedis() {
  if (client && client.isOpen) {
    await client.quit().catch(() => {});
  }
  connected = false;
}

module.exports = { getRedisClient, isRedisReady, closeRedis };
