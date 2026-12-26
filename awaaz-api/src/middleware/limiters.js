// src/middleware/limiters.js - Rate limiting (Lab 6)
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const config = require('../config/env');

const noop = (_req, _res, next) => next();

const globalLimiter = config.isTest
  ? noop
  : rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: config.isProd ? 500 : 3000,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      message: { error: { status: 429, code: 'RATE_LIMITED', message: 'Too many requests' } },
    });

const otpLimiter = config.isTest
  ? noop
  : rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: config.isProd ? 8 : 40,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      keyGenerator: (req) => `otp:${req.body?.phone || ipKeyGenerator(req.ip)}`,
      message: { error: { status: 429, code: 'RATE_LIMITED', message: 'Too many OTP requests. Try again later.' } },
    });

const voiceLimiter = config.isTest
  ? noop
  : rateLimit({
      windowMs: 60 * 1000,
      limit: config.isProd ? 30 : 120,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      keyGenerator: (req) => (req.user ? `voice:${req.user.id}` : ipKeyGenerator(req.ip)),
      message: { error: { status: 429, code: 'RATE_LIMITED', message: 'Too many voice commands. Wait a minute.' } },
    });

module.exports = { globalLimiter, otpLimiter, voiceLimiter };
