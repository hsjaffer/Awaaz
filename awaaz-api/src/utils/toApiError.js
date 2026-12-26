// src/utils/toApiError.js - Converts any thrown error into one consistent ApiError (Lab 3)
const mongoose = require('mongoose');
const { ZodError } = require('zod');
const ApiError = require('./ApiError');

function toApiError(err) {
  if (err instanceof ApiError) return err;

  if (err instanceof ZodError) {
    const details = err.issues.map((i) => ({
      field: i.path.join('.') || 'body',
      message: i.message,
    }));
    return ApiError.unprocessable('One or more fields are invalid', details);
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
    return ApiError.unprocessable('One or more fields are invalid', details);
  }

  if (err instanceof mongoose.Error.CastError) {
    return ApiError.badRequest(`'${err.value}' is not a valid ${err.kind} for ${err.path}`);
  }

  if (err.code === 11000) {
    const fields = Object.keys(err.keyValue || {});
    return ApiError.conflict('DUPLICATE_RESOURCE', `A record with this ${fields.join(', ')} already exists`);
  }

  if (err.type === 'entity.parse.failed') {
    return ApiError.badRequest('Request body is not valid JSON');
  }

  if (err.code === 'LIMIT_FILE_SIZE') {
    return ApiError.badRequest('Audio file is too large');
  }

  return new ApiError(500, 'INTERNAL_ERROR', 'Something went wrong');
}

module.exports = toApiError;
