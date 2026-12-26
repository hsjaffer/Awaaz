// src/controllers/business.controller.js - Direct REST endpoints for dashboard & business entities
const { z } = require('zod');
const businessService = require('../services/business.service');
const dashboardService = require('../services/dashboard.service');
const { getCacheStats } = require('../services/cache.service');
const AuditLog = require('../models/AuditLog');
const { emitToCustomer, emitToTenant } = require('../events/socket');
const { normalizePkPhone, isValidPkPhone } = require('../utils/phone');

const pkPhoneSchema = z
  .string()
  .transform(normalizePkPhone)
  .refine(isValidPkPhone, 'Phone number must be exactly 11 digits starting with 03 (e.g. 03001234567)');

const createCustomerSchema = z.object({
  name: z.string().min(1).max(100),
  phone: pkPhoneSchema,
  notes: z.string().max(300).optional(),
});

const createInvoiceSchema = z.object({
  customerId: z.string().optional(),
  customerName: z.string().min(1).max(100),
  amount: z.number().positive(),
  item: z.string().min(1).max(120).default('General item'),
  quantity: z.number().int().positive().default(1),
});

const recordPaymentSchema = z.object({
  customerId: z.string().optional(),
  customerName: z.string().min(1).max(100),
  invoiceId: z.string().optional(),
  amount: z.number().positive(),
  method: z.enum(['cash', 'bank', 'jazzcash', 'easypaisa', 'other']).default('cash'),
});

const updateStockSchema = z.object({
  item: z.string().min(1).max(120),
  quantity: z.number().int().positive(),
  unitPrice: z.number().nonnegative(),
  unit: z.string().min(1).max(40).default('unit'),
});

const reminderSchema = z.object({
  customerId: z.string().optional(),
  customerName: z.string().min(1).max(100),
  message: z.string().max(300).optional(),
});

exports.summary = async (_req, res) => {
  const { value, source, durationMs } = await dashboardService.getDashboardSummary();
  res.set('X-Cache', source === 'cache' ? 'HIT' : 'MISS');
  res.set('X-Cache-Time-Ms', String(durationMs));
  res.json({ data: value, meta: { source, durationMs, cache: getCacheStats() } });
};

exports.listCustomers = async (_req, res) => {
  res.json({ data: await businessService.listCustomers() });
};

exports.createCustomer = async (req, res) => {
  const input = createCustomerSchema.parse(req.body ?? {});
  const customer = await businessService.createCustomer(input);
  res.status(201).json({ data: customer });
};

exports.listProducts = async (_req, res) => {
  res.json({ data: await businessService.listProducts() });
};

exports.updateStock = async (req, res) => {
  const input = updateStockSchema.parse(req.body ?? {});
  const product = await businessService.updateStock(input);
  res.status(201).json({ data: product });
};

exports.listInvoices = async (req, res) => {
  const invoices = await businessService.listInvoices({
    status: req.query.status,
    limit: req.query.limit,
  });
  res.json({ data: invoices });
};

exports.createInvoice = async (req, res) => {
  const input = createInvoiceSchema.parse(req.body ?? {});
  const invoice = await businessService.createInvoice(input);
  emitToCustomer(invoice.customerPhone, 'notification:new', {
    type: 'invoice',
    invoiceNumber: invoice.invoiceNumber,
    total: invoice.total,
    businessName: invoice.businessName,
  });
  emitToTenant(req.user.tenantId, 'dashboard:updated', { reason: 'invoice.created' });
  res.status(201).json({ data: invoice });
};

exports.listPayments = async (_req, res) => {
  res.json({ data: await businessService.listPayments() });
};

exports.listExpenses = async (_req, res) => {
  res.json({ data: await businessService.listExpenses() });
};

exports.recordPayment = async (req, res) => {
  const input = recordPaymentSchema.parse(req.body ?? {});
  const result = await businessService.recordPayment(input);
  emitToCustomer(result.payment.customerPhone, 'notification:new', {
    type: 'payment',
    invoiceNumber: result.payment.invoiceNumber,
    amount: result.payment.amount,
    status: result.invoice?.status || 'advance_credit',
  });
  emitToTenant(req.user.tenantId, 'dashboard:updated', { reason: 'payment.recorded' });
  res.status(201).json({ data: result });
};

exports.listReminders = async (_req, res) => {
  res.json({ data: await businessService.listReminders() });
};

exports.sendReminder = async (req, res) => {
  const input = reminderSchema.parse(req.body ?? {});
  const reminder = await businessService.sendReminder(input);
  emitToCustomer(reminder.customerPhone, 'notification:new', {
    type: 'reminder',
    message: reminder.message,
    amountDue: reminder.amountDue,
  });
  res.status(201).json({ data: reminder });
};

exports.listAudit = async (req, res) => {
  const logs = await AuditLog.find({ tenantId: req.user.tenantId }).sort({ recordedAt: -1 }).limit(50);
  res.json({ data: logs });
};
