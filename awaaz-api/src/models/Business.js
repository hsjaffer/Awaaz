// src/models/Business.js - Each business owner has one isolated tenant
const mongoose = require('mongoose');
const { LANGUAGE_CODES } = require('../utils/i18n');

const businessSchema = new mongoose.Schema(
  {
    ownerPhone: { type: String, required: true, unique: true, trim: true },
    name: { type: String, default: '', trim: true, maxlength: 120 },
    spokenNameTranscript: { type: String, default: '' },
    language: { type: String, enum: LANGUAGE_CODES, default: 'ur' },
    onboardingComplete: { type: Boolean, default: false },
    invoiceSeq: { type: Number, default: 0 }, // Atomic sequence counter for unique invoice numbers per business
  },
  { timestamps: true }
);

module.exports = mongoose.model('Business', businessSchema);
