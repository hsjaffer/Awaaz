// src/models/Product.js - Tenant-scoped stock/inventory item
const mongoose = require('mongoose');
const tenantPlugin = require('../tenancy/tenantPlugin');

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    unit: { type: String, default: 'unit', trim: true, maxlength: 40 },
    price: { type: Number, required: true, min: 0 },
    stock: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

productSchema.plugin(tenantPlugin);
productSchema.index({ tenantId: 1, name: 1 }, { unique: true });

module.exports = mongoose.model('Product', productSchema);
