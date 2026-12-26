// src/config/env.js - Fail-fast environment configuration (Lab 1 pattern)
require('dotenv').config({ quiet: true });

const required = [];
if (process.env.NODE_ENV === 'production') {
  required.push('MONGO_URI', 'JWT_ACCESS_SECRET');
}

const missing = required.filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`Missing environment variables: ${missing.join(', ')}`);
  process.exit(1);
}

module.exports = {
  port: Number(process.env.PORT) || 3000,
  env: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  isTest: process.env.NODE_ENV === 'test',
  corsAllowedOrigins: (process.env.CORS_ALLOWED_ORIGINS || 'http://localhost:3001,http://127.0.0.1:3001')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/awaaz_business',
  redisUrl: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
  cacheTtlSeconds: Number(process.env.CACHE_TTL_SECONDS) || 60,
  kafkaEnabled: process.env.KAFKA_ENABLED === 'true',
  kafkaBrokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(',').map((s) => s.trim()),
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || 'dev-only-awaaz-access-secret-change-me',
  accessTokenTtl: process.env.ACCESS_TOKEN_TTL || '15m',
  refreshTokenTtlDays: Number(process.env.REFRESH_TOKEN_TTL_DAYS) || 7,
  otpTtlMinutes: Number(process.env.OTP_TTL_MINUTES) || 5,
  otpMaxAttempts: Number(process.env.OTP_MAX_ATTEMPTS) || 5,
  aiMode: process.env.AI_MODE || 'mock',
  maxAudioMb: Number(process.env.MAX_AUDIO_MB) || 5,
  maxAudioSeconds: Number(process.env.MAX_AUDIO_SECONDS) || 30,
  pendingActionTtlMinutes: Number(process.env.PENDING_ACTION_TTL_MINUTES) || 10,
  audioDeleteAfterProcess: process.env.AUDIO_DELETE_AFTER_PROCESS !== 'false',
  ollamaUrl: process.env.OLLAMA_URL || 'http://127.0.0.1:11434',
  ollamaModel: process.env.OLLAMA_MODEL || 'qwen2.5:3b',
  hfApiToken: process.env.HF_API_TOKEN || '',
  hfSttModel: process.env.HF_STT_MODEL || 'openai/whisper-large-v3-turbo',
  groqApiKey: process.env.GROQ_API_KEY || '',
  groqSttModel: process.env.GROQ_STT_MODEL || 'whisper-large-v3-turbo',
  groqLlmModel: process.env.GROQ_LLM_MODEL || 'qwen/qwen3.8-27b',
  logLevel: process.env.LOG_LEVEL || 'info',
};
