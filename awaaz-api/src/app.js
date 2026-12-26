// src/app.js - Express 5 app factory (separate from server.js so Supertest runs without opening a port!)
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const config = require('./config/env');
const correlation = require('./middleware/correlation');
const { globalLimiter } = require('./middleware/limiters');
const { requireJson, notFound, errorHandler } = require('./middleware/http');
const { metricsMiddleware, metricsHandler } = require('./monitoring/metrics');
const healthRoutes = require('./health/health.routes');

const authRoutes = require('./routes/v1/auth.routes');
const voiceRoutes = require('./routes/v1/voice.routes');
const businessRoutes = require('./routes/v1/business.routes');
const customerRoutes = require('./routes/v1/customer.routes');

async function createApp() {
  const app = express();
  app.disable('x-powered-by');

  // Health probes mounted BEFORE auth/rate-limit/logging so probes stay cheap (Lab 15)
  app.use('/health', healthRoutes);

  // Security headers + CSP (Lab 6)
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          scriptSrcAttr: ["'none'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'", ...config.corsAllowedOrigins],
          frameAncestors: ["'none'"],
          objectSrc: ["'none'"],
        },
      },
    })
  );

  // Strict CORS allowlist (Lab 6)
  app.use(
    cors({
      origin(origin, cb) {
        if (!origin) return cb(null, true); // curl / Postman / server-to-server
        if (config.corsAllowedOrigins.includes(origin)) return cb(null, true);
        return cb(new Error(`Origin ${origin} is not allowed by CORS`));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Correlation-Id', 'X-Request-Id'],
    })
  );

  app.use(correlation);
  app.use(metricsMiddleware);
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  app.use('/api', globalLimiter, requireJson);

  // Prometheus metrics endpoint (Lab 15)
  app.get('/metrics', metricsHandler);

  // Root info endpoint
  app.get('/', (_req, res) => {
    res.json({
      name: 'Awaaz Business API',
      version: '1.0.0',
      aiMode: config.aiMode,
      kafkaEnabled: config.kafkaEnabled,
      docs: '/api/v1/auth/languages',
    });
  });

  // API v1 routes
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/voice', voiceRoutes);
  app.use('/api/v1/business', businessRoutes);
  app.use('/api/v1/customer', customerRoutes);

  // 404 catch-all & centralized error handler MUST be last (Lab 1 & Lab 3)
  app.use(notFound);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
