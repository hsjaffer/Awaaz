// src/tenancy/tenantPlugin.js - Mongoose plugin enforcing tenantId on EVERY query, write & aggregation (Lab 8B)
const { currentTenant } = require('./context');

const QUERY_OPS = [
  'find',
  'findOne',
  'countDocuments',
  'findOneAndUpdate',
  'updateOne',
  'updateMany',
  'deleteOne',
  'deleteMany',
];

module.exports = function tenantPlugin(schema) {
  schema.add({
    tenantId: { type: String, required: true, index: true },
  });

  // Automatically scope every read/update/delete query to the active tenant
  schema.pre(QUERY_OPS, function () {
    const tenantId = currentTenant();
    this.where({ tenantId });
  });

  // Automatically stamp tenantId on document creation/save
  schema.pre('validate', function () {
    if (!this.tenantId) {
      this.tenantId = currentTenant();
    }
  });

  // Automatically prepend $match stage on aggregations
  schema.pre('aggregate', function () {
    const tenantId = currentTenant();
    this.pipeline().unshift({ $match: { tenantId } });
  });
};
