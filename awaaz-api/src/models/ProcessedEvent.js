// src/models/ProcessedEvent.js - Idempotency key store for Kafka consumers (Lab 8B)
const mongoose = require('mongoose');

const processedEventSchema = new mongoose.Schema({
  eventId: { type: String, required: true, unique: true },
  consumerGroup: { type: String, required: true },
  topic: { type: String, required: true },
  processedAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('ProcessedEvent', processedEventSchema);
