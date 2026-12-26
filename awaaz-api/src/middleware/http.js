// src/middleware/http.js - HTTP helpers & centralized error handler (Lab 1 & Lab 3)
const ApiError = require('../utils/ApiError');
const toApiError = require('../utils/toApiError');
const { logger } = require('../utils/logger');

function requireJson(req, res, next) {
  // Multipart uploads (voice audio) are allowed on /voice endpoints
  if (req.is('multipart/form-data')) return next();
  if (['POST', 'PUT', 'PATCH'].includes(req.method) && !req.is('application/json')) {
    return next(new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Content-Type must be application/json'));
  }
  next();
}

function methodNotAllowed(allowed) {
  return (req, res, next) => {
    res.set('Allow', allowed.join(', '));
    next(new ApiError(405, 'METHOD_NOT_ALLOWED', `${req.method} is not allowed on ${req.originalUrl}`));
  };
}

function notFound(req, _res, next) {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} does not exist`));
}

// Express 5 automatically forwards rejected async Promises here (no try/catch needed in routes!)
function errorHandler(err, _req, res, _next) {
  const apiErr = toApiError(err);
  if (apiErr.status >= 500) {
    logger.error({ err: err.message, stack: err.stack }, 'unhandled error');
  }
  res.status(apiErr.status).json({
    error: {
      status: apiErr.status,
      code: apiErr.code,
      message: apiErr.message,
      details: apiErr.details,
    },
  });
}

module.exports = { requireJson, methodNotAllowed, notFound, errorHandler };
