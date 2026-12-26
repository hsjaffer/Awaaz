// src/models/Customer.js - Tenant-scoped customer directory
const mongoose = require('mongoose');
const tenantPlugin = require('../tenancy/tenantPlugin');

const customerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    phone: { type: String, required: true, trim: true },
    notes: { type: String, default: '', maxlength: 300 },
  },
  { timestamps: true }
);

customerSchema.plugin(tenantPlugin);

// Unique customer phone PER business (two different shops can both have the same customer!)
customerSchema.index({ tenantId: 1, phone: 1 }, { unique: true });
customerSchema.index({ tenantId: 1, name: 1 });

module.exports = mongoose.model('Customer', customerSchema);
