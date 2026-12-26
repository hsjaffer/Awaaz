// src/utils/ApiError.js - Consistent error class used everywhere (Lab 1 & Lab 3)
class ApiError extends Error {
  constructor(status, code, message, details = []) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }

  static badRequest(msg, details = []) {
    return new ApiError(400, 'BAD_REQUEST', msg, details);
  }
  static unauthorized(msg, code = 'UNAUTHORIZED') {
    return new ApiError(401, code, msg);
  }
  static forbidden(msg) {
    return new ApiError(403, 'FORBIDDEN', msg);
  }
  static notFound(msg) {
    return new ApiError(404, 'NOT_FOUND', msg);
  }
  static conflict(code, msg) {
    return new ApiError(409, code, msg);
  }
  static unprocessable(msg, details = []) {
    return new ApiError(422, 'VALIDATION_FAILED', msg, details);
  }
  static tooMany(msg) {
    return new ApiError(429, 'RATE_LIMITED', msg);
  }
  static serviceUnavailable(code, msg) {
    return new ApiError(503, code, msg);
  }
}

module.exports = ApiError;
