// src/middleware/auth.js - JWT authentication, RBAC & tenant context binding (Lab 5 + Lab 8B)
const ApiError = require('../utils/ApiError');
const { verifyAccessToken } = require('../utils/tokens');
const { runWithTenant } = require('../tenancy/context');
const { logAls } = require('../utils/logger');

function requireAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return next(ApiError.unauthorized('Missing Bearer token'));
  }

  try {
    const payload = verifyAccessToken(header.slice(7));
    req.user = {
      id: payload.sub,
      role: payload.role,
      tenantId: payload.tenantId || null,
      language: payload.language || 'ur',
      phoneMasked: payload.phoneMasked || '',
    };

    // Update structured logger context with tenantId
    const logStore = logAls.getStore();
    if (logStore && req.user.tenantId) {
      logStore.tenantId = req.user.tenantId;
    }

    // IMPORTANT: Tenant context comes ONLY from the verified JWT token!
    // Any client-supplied x-tenant-id header or body.tenantId is IGNORED.
    if (req.user.role === 'owner' && req.user.tenantId) {
      return runWithTenant(req.user.tenantId, () => next());
    }

    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return next(ApiError.unauthorized('Access token expired', 'TOKEN_EXPIRED'));
    }
    return next(ApiError.unauthorized('Invalid access token'));
  }
}

function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(ApiError.unauthorized('Not authenticated'));
    if (!roles.includes(req.user.role)) {
      return next(ApiError.forbidden(`This route requires role: ${roles.join(' or ')}`));
    }
    next();
  };
}

module.exports = { requireAuth, requireRole };
