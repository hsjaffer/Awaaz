// src/middleware/correlation.js - Propagates x-correlation-id via AsyncLocalStorage (Lab 14)
const crypto = require('node:crypto');
const { logger, logAls } = require('../utils/logger');

const SAFE_ID = /^[A-Za-z0-9._-]{1,64}$/;

module.exports = function correlation(req, res, next) {
  const incoming = req.get('x-correlation-id') || req.get('x-request-id');
  const correlationId = incoming && SAFE_ID.test(incoming) ? incoming : `req-${crypto.randomUUID()}`;

  req.id = correlationId;
  res.set('X-Request-Id', correlationId);
  res.set('X-Correlation-Id', correlationId);

  const start = process.hrtime.bigint();

  logAls.run({ correlationId }, () => {
    logger.info({ method: req.method, path: req.originalUrl }, 'request received');
    res.on('finish', () => {
      const durationMs = Number((Number(process.hrtime.bigint() - start) / 1e6).toFixed(1));
      logger.info(
        {
          method: req.method,
          route: req.baseUrl + (req.route ? req.route.path : ''),
          status: res.statusCode,
          durationMs,
        },
        'request completed'
      );
    });
    next();
  });
};
