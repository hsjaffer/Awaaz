// src/models/Payment.js - Tenant-scoped payment linked to an invoice
const mongoose = require('mongoose');
const tenantPlugin = require('../tenancy/tenantPlugin');

const paymentSchema = new mongoose.Schema(
  {
    invoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', default: null },
    invoiceNumber: { type: String, default: 'DIRECT' },
    paymentType: { type: String, enum: ['invoice_payment', 'advance_credit'], default: 'invoice_payment' },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true },
    customerName: { type: String, required: true },
    customerPhone: { type: String, required: true, index: true },
    businessName: { type: String, default: 'Awaaz Shop' },
    amount: { type: Number, required: true, min: 1 },
    method: { type: String, enum: ['cash', 'bank', 'jazzcash', 'easypaisa', 'other'], default: 'cash' },
    paidAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

paymentSchema.plugin(tenantPlugin);
paymentSchema.index({ tenantId: 1, paidAt: -1 });
paymentSchema.index({ tenantId: 1, customerId: 1 });

module.exports = mongoose.model('Payment', paymentSchema);
