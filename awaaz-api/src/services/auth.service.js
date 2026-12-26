// src/services/auth.service.js - Phone-only OTP login, business onboarding & JWT rotation (Task 3)
const crypto = require('node:crypto');
const config = require('../config/env');
const User = require('../models/User');
const Business = require('../models/Business');
const OtpCode = require('../models/OtpCode');
const ApiError = require('../utils/ApiError');
const { LANGUAGE_CODES } = require('../utils/i18n');
const { otpProvider } = require('./otpProvider');
const { sha256, signAccessToken, issueRefreshToken, rotateRefreshToken } = require('../utils/tokens');
const { logger, maskPhone } = require('../utils/logger');
const { normalizePkPhone, isValidPkPhone } = require('../utils/phone');

function normalizePhone(phone) {
  const clean = normalizePkPhone(phone);
  if (!isValidPkPhone(clean)) {
    throw ApiError.badRequest('Enter a valid 11-digit Pakistani mobile number (e.g. 03001234567)');
  }
  return clean;
}

async function requestOtp({ phone, role = 'owner' }) {
  const cleanPhone = normalizePhone(phone);
  if (!['owner', 'customer'].includes(role)) {
    throw ApiError.badRequest('Role must be owner or customer');
  }

  // Generate 6-digit OTP & store ONLY its SHA-256 hash
  const code = String(crypto.randomInt(100000, 999999));
  const expiresAt = new Date(Date.now() + config.otpTtlMinutes * 60 * 1000);

  await OtpCode.deleteMany({ phone: cleanPhone });
  await OtpCode.create({
    phone: cleanPhone,
    codeHash: sha256(code),
    role,
    attempts: 0,
    expiresAt,
  });

  await otpProvider.send(cleanPhone, code);

  return {
    phoneMasked: maskPhone(cleanPhone),
    expiresInSeconds: config.otpTtlMinutes * 60,
    // Convenience field ONLY in development/test so viva & automated tests stay effortless
    ...(config.isProd ? {} : { devOtp: code }),
  };
}

async function verifyOtp({ phone, code, role = 'owner' }) {
  const cleanPhone = normalizePhone(phone);
  const record = await OtpCode.findOne({ phone: cleanPhone });

  if (!record || record.expiresAt.getTime() < Date.now()) {
    throw ApiError.unauthorized('OTP expired or not found. Please request a new code.', 'OTP_EXPIRED');
  }

  if (record.attempts >= config.otpMaxAttempts) {
    await OtpCode.deleteOne({ _id: record._id });
    throw ApiError.tooMany('Maximum OTP attempts exceeded. Request a new code.');
  }

  const matches = crypto.timingSafeEqual(
    Buffer.from(record.codeHash, 'hex'),
    Buffer.from(sha256(String(code).trim()), 'hex')
  );

  if (!matches) {
    record.attempts += 1;
    await record.save();
    logger.warn({ phoneMasked: maskPhone(cleanPhone), attempts: record.attempts }, 'invalid OTP attempt');
    throw ApiError.unauthorized('Invalid OTP code', 'INVALID_OTP');
  }

  await OtpCode.deleteOne({ _id: record._id });

  // Find or create user; for owners, auto-create a new Business tenant on first login!
  let user = await User.findOne({ phone: cleanPhone });
  let business = null;
  let isNewUser = false;

  if (!user) {
    isNewUser = true;
    const effectiveRole = record.role || role;
    if (effectiveRole === 'owner') {
      business = await Business.create({
        ownerPhone: cleanPhone,
        name: '',
        language: 'ur',
        onboardingComplete: false,
      });
      user = await User.create({
        phone: cleanPhone,
        role: 'owner',
        language: 'ur',
        tenantId: business._id.toString(),
      });
    } else {
      user = await User.create({
        phone: cleanPhone,
        role: 'customer',
        language: 'ur',
        tenantId: null,
      });
    }
  } else if (user.role === 'owner' && user.tenantId) {
    business = await Business.findById(user.tenantId);
  }

  const accessToken = signAccessToken(user);
  const refresh = await issueRefreshToken(user);

  logger.info({ role: user.role, isNewUser, phoneMasked: maskPhone(cleanPhone) }, 'user logged in via OTP');

  return {
    accessToken,
    refresh,
    user: user.toPublicJSON(),
    business: business
      ? {
          id: business._id.toString(),
          name: business.name,
          language: business.language,
          onboardingComplete: business.onboardingComplete,
        }
      : null,
    isNewUser,
  };
}

async function completeOnboarding({ userId, tenantId, language, businessName }) {
  if (!LANGUAGE_CODES.includes(language)) {
    throw ApiError.unprocessable('Unsupported language', [
      { field: 'language', message: `Must be one of: ${LANGUAGE_CODES.join(', ')}` },
    ]);
  }
  const cleanName = String(businessName || '').trim();
  if (!cleanName) {
    throw ApiError.unprocessable('Business name is required', [
      { field: 'businessName', message: 'Speak or provide your business name' },
    ]);
  }

  const business = await Business.findByIdAndUpdate(
    tenantId,
    {
      language,
      name: cleanName,
      spokenNameTranscript: cleanName,
      onboardingComplete: true,
    },
    { new: true }
  );
  if (!business) throw ApiError.notFound('Business not found');

  const user = await User.findByIdAndUpdate(userId, { language }, { new: true });
  const accessToken = signAccessToken(user);

  return {
    accessToken,
    user: user.toPublicJSON(),
    business: {
      id: business._id.toString(),
      name: business.name,
      language: business.language,
      onboardingComplete: business.onboardingComplete,
    },
  };
}

async function refreshSession(rawToken) {
  const result = await rotateRefreshToken(rawToken);
  if (!result.ok) {
    if (result.reason === 'TOKEN_REUSE_DETECTED') {
      logger.warn('refresh token reuse detected - family revoked');
      throw ApiError.unauthorized('Refresh token reuse detected. Please log in again.', 'TOKEN_REUSE_DETECTED');
    }
    throw ApiError.unauthorized('Invalid or expired refresh token', 'INVALID_REFRESH_TOKEN');
  }

  const user = await User.findById(result.doc.userId);
  if (!user) throw ApiError.unauthorized('User no longer exists');

  const refresh = await issueRefreshToken(user, result.doc.familyId);
  const accessToken = signAccessToken(user);
  return { accessToken, refresh, user: user.toPublicJSON() };
}

async function updateLanguage({ userId, tenantId, language }) {
  if (!LANGUAGE_CODES.includes(language)) {
    throw ApiError.unprocessable('Unsupported language');
  }
  const user = await User.findByIdAndUpdate(userId, { language }, { new: true });
  if (!user) throw ApiError.notFound('User not found');
  let business = null;
  if (tenantId) {
    business = await Business.findByIdAndUpdate(tenantId, { language }, { new: true });
  }
  const accessToken = signAccessToken(user);
  return {
    accessToken,
    user: user.toPublicJSON(),
    business: business
      ? {
          id: business._id.toString(),
          name: business.name,
          language: business.language,
          onboardingComplete: business.onboardingComplete,
        }
      : null,
  };
}

module.exports = { normalizePhone, requestOtp, verifyOtp, completeOnboarding, updateLanguage, refreshSession };
