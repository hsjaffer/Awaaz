// src/controllers/auth.controller.js
const { z } = require('zod');
const authService = require('../services/auth.service');
const Business = require('../models/Business');
const User = require('../models/User');
const { LANGUAGES, LANGUAGE_CODES } = require('../utils/i18n');
const { speechToText } = require('../ai/pipeline');
const { deleteAudioFile } = require('../services/voice.service');
const ApiError = require('../utils/ApiError');
const {
  REFRESH_COOKIE,
  setRefreshCookie,
  clearRefreshCookie,
  revokeRefreshToken,
} = require('../utils/tokens');

const requestOtpSchema = z.object({
  phone: z.string().min(10).max(16),
  role: z.enum(['owner', 'customer']).default('owner'),
});

const verifyOtpSchema = z.object({
  phone: z.string().min(10).max(16),
  code: z.string().regex(/^\d{6}$/, 'OTP must be 6 digits'),
  role: z.enum(['owner', 'customer']).default('owner'),
});

const onboardingSchema = z.object({
  language: z.enum(LANGUAGE_CODES),
  businessName: z.string().min(1).max(120),
});

exports.languages = (_req, res) => {
  res.json({ data: Object.values(LANGUAGES) });
};

exports.requestOtp = async (req, res) => {
  const input = requestOtpSchema.parse(req.body ?? {});
  const result = await authService.requestOtp(input);
  res.json({ data: result });
};

exports.verifyOtp = async (req, res) => {
  const input = verifyOtpSchema.parse(req.body ?? {});
  const result = await authService.verifyOtp(input);
  setRefreshCookie(res, result.refresh.raw, result.refresh.expiresAt);
  res.json({
    data: {
      accessToken: result.accessToken,
      user: result.user,
      business: result.business,
      isNewUser: result.isNewUser,
    },
  });
};

exports.transcribeName = async (req, res) => {
  const audioPath = req.file?.path;
  if (!audioPath) {
    throw ApiError.badRequest('Upload an audio file');
  }
  const language = LANGUAGE_CODES.includes(req.body?.language) ? req.body.language : 'ur';
  try {
    const result = await speechToText({ audioPath, language });
    res.json({ data: { text: result.transcript, confidence: result.confidence, model: result.model } });
  } finally {
    deleteAudioFile(audioPath);
  }
};

exports.updateLanguage = async (req, res) => {
  const schema = z.object({ language: z.enum(LANGUAGE_CODES) });
  const { language } = schema.parse(req.body ?? {});
  const result = await authService.updateLanguage({
    userId: req.user.id,
    tenantId: req.user.tenantId,
    language,
  });
  res.json({ data: result });
};

exports.onboarding = async (req, res) => {
  const input = onboardingSchema.parse(req.body ?? {});
  const result = await authService.completeOnboarding({
    userId: req.user.id,
    tenantId: req.user.tenantId,
    language: input.language,
    businessName: input.businessName,
  });
  res.json({ data: result });
};

exports.refresh = async (req, res) => {
  const raw = req.cookies?.[REFRESH_COOKIE];
  const result = await authService.refreshSession(raw);
  setRefreshCookie(res, result.refresh.raw, result.refresh.expiresAt);
  res.json({ data: { accessToken: result.accessToken, user: result.user } });
};

exports.logout = async (req, res) => {
  await revokeRefreshToken(req.cookies?.[REFRESH_COOKIE]);
  clearRefreshCookie(res);
  res.json({ data: { message: 'Logged out' } });
};

exports.me = async (req, res) => {
  const user = await User.findById(req.user.id);
  const business = req.user.tenantId ? await Business.findById(req.user.tenantId) : null;
  res.json({
    data: {
      user: user ? user.toPublicJSON() : null,
      business: business
        ? {
            id: business._id.toString(),
            name: business.name,
            language: business.language,
            onboardingComplete: business.onboardingComplete,
          }
        : null,
    },
  });
};
