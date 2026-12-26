// src/models/OtpCode.js - Hashed 6-digit OTP with expiry and attempt limit
const mongoose = require('mongoose');

const otpCodeSchema = new mongoose.Schema(
  {
    phone: { type: String, required: true, index: true },
    codeHash: { type: String, required: true }, // SHA-256 hash - never plain OTP!
    role: { type: String, enum: ['owner', 'customer'], default: 'owner' },
    attempts: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

// MongoDB automatically deletes expired OTPs
otpCodeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('OtpCode', otpCodeSchema);
