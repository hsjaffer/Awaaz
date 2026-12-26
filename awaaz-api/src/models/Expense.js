// src/models/Expense.js - Tenant-scoped outgoing payment / shop expense
const mongoose = require('mongoose');
const tenantPlugin = require('../tenancy/tenantPlugin');

const expenseSchema = new mongoose.Schema(
  {
    recipient: { type: String, required: true, trim: true, maxlength: 120 },
    category: { type: String, default: 'general', trim: true, maxlength: 60 },
    amount: { type: Number, required: true, min: 1 },
    note: { type: String, default: '', maxlength: 300 },
    paidAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

expenseSchema.plugin(tenantPlugin);
expenseSchema.index({ tenantId: 1, paidAt: -1 });

module.exports = mongoose.model('Expense', expenseSchema);
