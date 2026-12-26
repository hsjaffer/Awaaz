// src/utils/tokens.js - JWT access tokens + rotating hashed refresh tokens with reuse detection (Lab 5)
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const config = require('../config/env');
const RefreshToken = require('../models/RefreshToken');

const REFRESH_COOKIE = 'awaaz_refresh';

const sha256 = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');

function signAccessToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      tenantId: user.tenantId ? user.tenantId.toString() : null,
      language: user.language || 'ur',
      phoneMasked: user.phone ? `****${String(user.phone).slice(-4)}` : '',
    },
    config.jwtAccessSecret,
    { expiresIn: config.accessTokenTtl }
  );
}

function verifyAccessToken(token) {
  return jwt.verify(token, config.jwtAccessSecret);
}

async function issueRefreshToken(user, existingFamilyId = null) {
  const raw = crypto.randomBytes(40).toString('hex');
  const familyId = existingFamilyId || crypto.randomUUID();
  const expiresAt = new Date(Date.now() + config.refreshTokenTtlDays * 24 * 60 * 60 * 1000);

  await RefreshToken.create({
    tokenHash: sha256(raw),
    userId: user._id,
    familyId,
    expiresAt,
  });

  return { raw, expiresAt, familyId };
}

async function rotateRefreshToken(raw) {
  if (!raw) return { ok: false, reason: 'MISSING' };
  const doc = await RefreshToken.findOne({ tokenHash: sha256(raw) });
  if (!doc) return { ok: false, reason: 'INVALID' };

  // Reuse detection (Lab 5 Graded Task 1): spent token replayed -> revoke entire family!
  if (doc.usedAt) {
    await RefreshToken.deleteMany({ familyId: doc.familyId });
    return { ok: false, reason: 'TOKEN_REUSE_DETECTED' };
  }

  if (doc.expiresAt.getTime() < Date.now()) {
    await RefreshToken.deleteOne({ _id: doc._id });
    return { ok: false, reason: 'EXPIRED' };
  }

  doc.usedAt = new Date();
  await doc.save();

  return { ok: true, doc };
}

async function revokeRefreshToken(raw) {
  if (!raw) return;
  await RefreshToken.deleteOne({ tokenHash: sha256(raw) });
}

async function revokeAllForUser(userId) {
  await RefreshToken.deleteMany({ userId });
}

function setRefreshCookie(res, raw, expiresAt) {
  res.cookie(REFRESH_COOKIE, raw, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProd,
    path: '/api/v1/auth',
    expires: expiresAt,
  });
}

function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE, { path: '/api/v1/auth' });
}

module.exports = {
  REFRESH_COOKIE,
  sha256,
  signAccessToken,
  verifyAccessToken,
  issueRefreshToken,
  rotateRefreshToken,
  revokeRefreshToken,
  revokeAllForUser,
  setRefreshCookie,
  clearRefreshCookie,
};
