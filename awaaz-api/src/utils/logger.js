// src/utils/logger.js - Structured JSON logging with Pino 9, AsyncLocalStorage correlationId & phone masking (Lab 14 + Project Task 3/5)
const pino = require('pino');
const { AsyncLocalStorage } = require('node:async_hooks');

const logAls = new AsyncLocalStorage();
const capturedLines = []; // Used only in tests to assert redaction and tracing

// Mask Pakistani phone numbers so personal data is never logged in plain text
function maskPhone(phone) {
  if (!phone) return '';
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length < 4) return '****';
  return `${'*'.repeat(Math.max(0, digits.length - 4))}${digits.slice(-4)}`;
}

const isTest = process.env.NODE_ENV === 'test';
const stream = isTest
  ? {
      write: (line) => {
        try {
          capturedLines.push(JSON.parse(line));
        } catch {
          // ignore
        }
      },
    }
  : process.stdout;

const logger = pino(
  {
    level: process.env.LOG_LEVEL || 'info',
    base: { service: 'awaaz-api' },
    redact: [
      'req.headers.authorization',
      'headers.authorization',
      'password',
      'otp',
      'code',
      'accessToken',
      'refreshToken',
      'token',
      'phone',
      'ownerPhone',
    ],
    mixin() {
      const store = logAls.getStore();
      return store ? { correlationId: store.correlationId, tenantId: store.tenantId || undefined } : {};
    },
  },
  stream
);

module.exports = { logger, logAls, capturedLines, maskPhone };
