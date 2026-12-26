// src/models/VoiceCommand.js - Tracks full voice command lifecycle & expiring pending actions
const mongoose = require('mongoose');
const tenantPlugin = require('../tenancy/tenantPlugin');
const { LANGUAGE_CODES } = require('../utils/i18n');

const voiceCommandSchema = new mongoose.Schema(
  {
    language: { type: String, enum: LANGUAGE_CODES, default: 'ur' },
    source: { type: String, enum: ['audio', 'mock_audio', 'text_inject'], default: 'audio' },
    audioDeleted: { type: Boolean, default: true },
    durationSec: { type: Number, default: 0 },
    transcript: { type: String, default: '' },
    englishText: { type: String, default: '' },
    confidence: { type: Number, default: 1, min: 0, max: 1 },
    models: { type: mongoose.Schema.Types.Mixed, default: {} },
    schemaValidated: { type: Boolean, default: false },
    status: {
      type: String,
      enum: [
        'listening',
        'understanding',
        'ready_to_confirm',
        'needs_clarification',
        'unsupported',
        'confirmed',
        'done',
        'cancelled',
        'expired',
        'failed',
      ],
      default: 'understanding',
    },
    actions: { type: [mongoose.Schema.Types.Mixed], default: [] }, // Strictly validated JSON actions
    clarificationMessage: { type: String, default: '' },
    ambiguityOptions: { type: [mongoose.Schema.Types.Mixed], default: [] }, // For unknown/duplicate customers
    resultSummary: { type: [mongoose.Schema.Types.Mixed], default: [] },
    errorReason: { type: String, default: '' },
    correlationId: { type: String, default: '' },
    expiresAt: { type: Date, default: null },
    confirmedAt: { type: Date, default: null },
    executedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

voiceCommandSchema.plugin(tenantPlugin);
voiceCommandSchema.index({ tenantId: 1, createdAt: -1 });
voiceCommandSchema.index({ tenantId: 1, status: 1, expiresAt: 1 });

module.exports = mongoose.model('VoiceCommand', voiceCommandSchema);
