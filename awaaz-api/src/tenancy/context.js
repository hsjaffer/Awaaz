// src/tenancy/context.js - Single source of truth for tenant context (Lab 8B pattern)
// Tenant ALWAYS comes from the verified JWT token, NEVER from a client header or body field!
const { AsyncLocalStorage } = require('node:async_hooks');

const tenantAls = new AsyncLocalStorage();

function runWithTenant(tenantId, fn) {
  if (!tenantId) {
    throw new Error('Cannot enter tenant context without tenantId');
  }
  return tenantAls.run({ tenantId: String(tenantId) }, fn);
}

function currentTenant() {
  const store = tenantAls.getStore();
  if (!store || !store.tenantId) {
    // Fail closed: any forgotten filter raises an error instead of leaking data
    throw new Error('No tenant context: refusing to query');
  }
  return store.tenantId;
}

function maybeTenant() {
  return tenantAls.getStore()?.tenantId || null;
}

module.exports = { tenantAls, runWithTenant, currentTenant, maybeTenant };
