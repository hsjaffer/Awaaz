// src/server.js - Entry point: connects MongoDB, Redis, Socket.IO, and handles graceful shutdown (Lab 1 & 15)
const http = require('node:http');
const config = require('./config/env');
const { connectDB } = require('./config/db');
const { getRedisClient, closeRedis } = require('./config/redis');
const { disconnectProducer } = require('./events/producer');
const { initSocket } = require('./events/socket');
const createApp = require('./app');
const state = require('./health/state');
const { logger } = require('./utils/logger');
const mongoose = require('mongoose');

async function start() {
  await connectDB(config.mongoUri);
  logger.info('MongoDB connected');

  // Initialize optional Redis connection (fails gracefully if Redis is stopped)
  getRedisClient();

  const app = await createApp();
  const server = http.createServer(app);
  initSocket(server);

  server.listen(config.port, () => {
    logger.info(
      { port: config.port, aiMode: config.aiMode, kafkaEnabled: config.kafkaEnabled },
      `Awaaz Business API listening on http://localhost:${config.port}`
    );
  });

  const shutdown = (signal) => {
    logger.info({ signal }, 'graceful shutdown started');
    state.shuttingDown = true; // readiness turns 503 while draining
    server.close(async () => {
      await disconnectProducer();
      await closeRedis();
      await mongoose.connection.close();
      logger.info('shutdown complete');
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };

  ['SIGTERM', 'SIGINT'].forEach((sig) => process.once(sig, () => shutdown(sig)));
}

start().catch((err) => {
  console.error('Startup failed:', err.message);
  process.exit(1);
});
