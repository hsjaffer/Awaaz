// src/models/AuditLog.js - Append-only audit log for Kafka events & unsupported requests
const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema(
  {
    eventId: { type: String, index: true },
    eventType: { type: String, required: true, index: true },
    tenantId: { type: String, index: true },
    correlationId: { type: String, default: '' },
    payload: { type: mongoose.Schema.Types.Mixed, default: {} },
    recordedAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

auditLogSchema.index({ tenantId: 1, recordedAt: -1 });

module.exports = mongoose.model('AuditLog', auditLogSchema);
