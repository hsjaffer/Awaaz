// src/models/Notification.js - Simulated in-app customer notifications (no real SMS/WhatsApp)
const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    tenantId: { type: String, required: true, index: true },
    businessName: { type: String, default: 'Awaaz Shop' },
    customerPhone: { type: String, required: true, index: true },
    type: { type: String, enum: ['invoice', 'payment', 'reminder', 'discount', 'message'], required: true },
    title: { type: String, required: true, maxlength: 160 },
    body: { type: String, required: true, maxlength: 500 },
    amount: { type: Number, default: 0 },
    read: { type: Boolean, default: false },
  },
  { timestamps: true }
);

notificationSchema.index({ customerPhone: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
