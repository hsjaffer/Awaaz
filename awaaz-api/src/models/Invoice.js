// src/models/Invoice.js - Tenant-scoped invoice with line items, unique number per tenant & payment status
const mongoose = require('mongoose');
const tenantPlugin = require('../tenancy/tenantPlugin');

const lineItemSchema = new mongoose.Schema(
  {
    item: { type: String, required: true, trim: true },
    quantity: { type: Number, default: 1, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const invoiceSchema = new mongoose.Schema(
  {
    invoiceNumber: { type: String, required: true, trim: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true },
    customerName: { type: String, required: true },
    customerPhone: { type: String, required: true, index: true },
    businessName: { type: String, default: 'Awaaz Shop' },
    items: { type: [lineItemSchema], default: [] },
    subtotal: { type: Number, required: true, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    total: { type: Number, required: true, min: 0 },
    paidAmount: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ['unpaid', 'partly_paid', 'paid'],
      default: 'unpaid',
    },
    issuedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

invoiceSchema.plugin(tenantPlugin);

// Required by Task 2 & Task 3: Invoice number must be UNIQUE per business/tenant
invoiceSchema.index({ tenantId: 1, invoiceNumber: 1 }, { unique: true });
invoiceSchema.index({ tenantId: 1, issuedAt: -1 });
invoiceSchema.index({ tenantId: 1, customerId: 1, status: 1 });

module.exports = mongoose.model('Invoice', invoiceSchema);
