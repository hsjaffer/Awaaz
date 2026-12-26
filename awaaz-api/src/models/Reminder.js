// src/models/Reminder.js - Tenant-scoped payment reminders
const mongoose = require('mongoose');
const tenantPlugin = require('../tenancy/tenantPlugin');

const reminderSchema = new mongoose.Schema(
  {
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true },
    customerName: { type: String, required: true },
    customerPhone: { type: String, required: true, index: true },
    businessName: { type: String, default: 'Awaaz Shop' },
    amountDue: { type: Number, default: 0, min: 0 },
    message: { type: String, required: true, maxlength: 400 },
    sentAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

reminderSchema.plugin(tenantPlugin);
reminderSchema.index({ tenantId: 1, sentAt: -1 });

module.exports = mongoose.model('Reminder', reminderSchema);
