// src/models/User.js - Owner or Customer account (phone-number-only login)
const mongoose = require('mongoose');
const { LANGUAGE_CODES } = require('../utils/i18n');

const userSchema = new mongoose.Schema(
  {
    phone: { type: String, required: true, unique: true, trim: true },
    name: { type: String, default: '', trim: true, maxlength: 100 },
    role: { type: String, enum: ['owner', 'customer'], default: 'owner' },
    language: { type: String, enum: LANGUAGE_CODES, default: 'ur' },
    tenantId: { type: String, default: null }, // Set for owners; null for customers who view across businesses
  },
  { timestamps: true }
);

userSchema.methods.toPublicJSON = function () {
  return {
    id: this._id.toString(),
    phone: this.phone,
    name: this.name,
    role: this.role,
    language: this.language,
    tenantId: this.tenantId,
  };
};

module.exports = mongoose.model('User', userSchema);
