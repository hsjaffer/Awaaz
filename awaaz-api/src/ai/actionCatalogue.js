// src/ai/actionCatalogue.js - Strict Zod schema catalogue for all allowed business actions (Task 1)
// IMPORTANT: Model output is NEVER executed directly. Only validated catalogue actions may run after owner confirmation.
const { z } = require('zod');
const { normalizePkPhone, isValidPkPhone } = require('../utils/phone');

const createInvoiceSchema = z.object({
  type: z.literal('CREATE_INVOICE'),
  customerName: z.string().min(1).max(100),
  customerId: z.string().optional(),
  amount: z.number().positive().max(100000000),
  item: z.string().min(1).max(120).default('General item'),
  quantity: z.number().int().positive().max(100000).default(1),
});

const recordPaymentSchema = z.object({
  type: z.literal('RECORD_PAYMENT'),
  customerName: z.string().min(1).max(100),
  customerId: z.string().optional(),
  amount: z.number().positive().max(100000000),
  method: z.enum(['cash', 'bank', 'jazzcash', 'easypaisa', 'other']).default('cash'),
});

const applyDiscountSchema = z.object({
  type: z.literal('APPLY_DISCOUNT'),
  customerName: z.string().min(1).max(100),
  customerId: z.string().optional(),
  amount: z.number().positive().max(100000000),
});

const updateStockSchema = z.object({
  type: z.literal('UPDATE_STOCK'),
  item: z.string().min(1).max(120),
  quantity: z.number().int().positive().max(100000),
  unitPrice: z.number().nonnegative().max(10000000),
  unit: z.string().min(1).max(40).default('unit'),
});

const createCustomerSchema = z.object({
  type: z.literal('CREATE_CUSTOMER'),
  name: z.string().min(1).max(100),
  phone: z
    .string()
    .transform(normalizePkPhone)
    .refine(isValidPkPhone, 'Phone number must be 11 digits starting with 03 (e.g. 03001234567)'),
});

const sendReminderSchema = z.object({
  type: z.literal('SEND_REMINDER'),
  customerName: z.string().min(1).max(100),
  customerId: z.string().optional(),
  message: z.string().max(300).optional(),
});

const sendNotificationSchema = z.object({
  type: z.literal('SEND_NOTIFICATION'),
  customerName: z.string().min(1).max(100),
  customerId: z.string().optional(),
  message: z.string().min(1).max(300),
});

const recordExpenseSchema = z.object({
  type: z.literal('RECORD_EXPENSE'),
  recipient: z.string().min(1).max(120),
  amount: z.number().positive().max(100000000),
  category: z.string().max(60).default('general'),
});

const queryTodaySalesSchema = z.object({
  type: z.literal('QUERY_TODAY_SALES'),
});

const queryPendingDuesSchema = z.object({
  type: z.literal('QUERY_PENDING_DUES'),
});

const queryBestCustomerSchema = z.object({
  type: z.literal('QUERY_BEST_CUSTOMER'),
});

const actionSchema = z.discriminatedUnion('type', [
  createInvoiceSchema,
  recordPaymentSchema,
  recordExpenseSchema,
  applyDiscountSchema,
  updateStockSchema,
  createCustomerSchema,
  sendReminderSchema,
  sendNotificationSchema,
  queryTodaySalesSchema,
  queryPendingDuesSchema,
  queryBestCustomerSchema,
]);

const catalogueResultSchema = z.object({
  status: z.enum(['ready', 'needs_clarification', 'unsupported', 'low_confidence']),
  actions: z.array(actionSchema).default([]),
  clarification: z.string().default(''),
  missingField: z.string().default(''),
  confidence: z.number().min(0).max(1).default(0.9),
});

const ALLOWED_ACTION_TYPES = [
  'CREATE_INVOICE',
  'RECORD_PAYMENT',
  'RECORD_EXPENSE',
  'APPLY_DISCOUNT',
  'UPDATE_STOCK',
  'CREATE_CUSTOMER',
  'SEND_REMINDER',
  'SEND_NOTIFICATION',
  'QUERY_TODAY_SALES',
  'QUERY_PENDING_DUES',
  'QUERY_BEST_CUSTOMER',
];

const ACTION_ICONS = {
  CREATE_INVOICE: '🧾',
  RECORD_PAYMENT: '💰',
  RECORD_EXPENSE: '💸',
  APPLY_DISCOUNT: '🏷️',
  UPDATE_STOCK: '📦',
  CREATE_CUSTOMER: '👤',
  SEND_REMINDER: '🔔',
  SEND_NOTIFICATION: '📩',
  QUERY_TODAY_SALES: '📊',
  QUERY_PENDING_DUES: '⏳',
  QUERY_BEST_CUSTOMER: '🏆',
};

function validateActions(raw) {
  return catalogueResultSchema.safeParse(raw);
}

module.exports = {
  actionSchema,
  catalogueResultSchema,
  ALLOWED_ACTION_TYPES,
  ACTION_ICONS,
  validateActions,
};
