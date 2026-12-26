// src/middleware/upload.js - Secure audio upload middleware with MIME & size limits (Task 1 & Task 3)
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const multer = require('multer');
const config = require('../config/env');
const ApiError = require('../utils/ApiError');

const uploadDir = path.join(__dirname, '..', '..', 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'video/webm',
  'audio/ogg',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/mp4',
  'audio/x-m4a',
  'audio/m4a',
  'audio/aac',
  'audio/flac',
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.webm';
    const safeExt = ['.webm', '.ogg', '.mp3', '.wav', '.m4a', '.mp4', '.aac'].includes(ext) ? ext : '.webm';
    cb(null, `cmd-${crypto.randomUUID()}${safeExt}`);
  },
});

const uploadAudio = multer({
  storage,
  limits: {
    fileSize: config.maxAudioMb * 1024 * 1024, // Default 5 MB
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    // Strip codec parameters like "audio/webm;codecs=opus" -> "audio/webm"
    const baseMime = String(file.mimetype || '').split(';')[0].trim().toLowerCase();
    if (!ALLOWED_AUDIO_MIMES.has(baseMime)) {
      return cb(new ApiError(415, 'INVALID_AUDIO_TYPE', `Unsupported audio type: ${file.mimetype}`));
    }
    cb(null, true);
  },
});

module.exports = { uploadAudio, uploadDir, ALLOWED_AUDIO_MIMES };
