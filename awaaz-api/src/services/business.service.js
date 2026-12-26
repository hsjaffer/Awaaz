// src/services/business.service.js - Implements EVERY action in the catalogue end-to-end (Task 2)
const mongoose = require('mongoose');
const Business = require('../models/Business');
const Customer = require('../models/Customer');
const Product = require('../models/Product');
const Invoice = require('../models/Invoice');
const Payment = require('../models/Payment');
const Expense = require('../models/Expense');
const Reminder = require('../models/Reminder');
const Notification = require('../models/Notification');
const ApiError = require('../utils/ApiError');
const { currentTenant } = require('../tenancy/context');
const { invalidateDashboard } = require('./dashboard.service');
const { normalizePkPhone, isValidPkPhone } = require('../utils/phone');

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function computeInvoiceStatus(total, paidAmount) {
  if (paidAmount >= total) return 'paid';
  if (paidAmount > 0) return 'partly_paid';
  return 'unpaid';
}

async function nextInvoiceNumber(tenantId) {
  const biz = await Business.findByIdAndUpdate(
    tenantId,
    { $inc: { invoiceSeq: 1 } },
    { new: true }
  );
  if (!biz) throw ApiError.notFound('Business not found');
  return `INV-${String(biz.invoiceSeq).padStart(4, '0')}`;
}

async function getBusinessName(tenantId) {
  const biz = await Business.findById(tenantId).select('name');
  return biz?.name || 'Awaaz Shop';
}

// Normalize common Pakistani name transliteration variants (e.g. Ahmad/Ahmed, Mohammad/Muhammad, Thana/Sana)
function normalizeNameKey(name) {
  return String(name || '')
    .toLowerCase()
    .trim()
    .replace(/^(mr\.?|ms\.?|mrs\.?|bhai|sahib|ji)\s+/i, '')
    .replace(/\s+(bhai|sahib|ji)$/i, '')
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/thana/g, 'sana')
    .replace(/ahmad/g, 'ahmed')
    .replace(/mohammad|mohammed|muhammed|mohd/g, 'muhammad')
    .replace(/osman|uthman/g, 'usman')
    .replace(/aisha|aysha|aayesha/g, 'ayesha')
    .replace(/fatma/g, 'fatima')
    .replace(/([a-z])\1+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function editDistance(a, b) {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 2) return 3;
  const dp = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      dp[i][j] =
        a[i - 1] === b[j - 1]
          ? dp[i - 1][j - 1]
          : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[m][n];
}

// Handles unknown, spelling-variant or ambiguous customer names (e.g., two customers called Ahmed)
async function resolveCustomer({ customerId, customerName }) {
  if (customerId) {
    const exact = await Customer.findById(customerId);
    if (!exact) return { found: false, matches: [] };
    return { found: true, customer: exact };
  }

  const query = String(customerName || '').trim();
  if (!query) return { found: false, ambiguous: false, matches: [] };

  // 1. Direct case-insensitive substring match (fast indexed path)
  const matches = await Customer.find({
    name: mongoose.trusted({ $regex: escapeRegex(query), $options: 'i' }),
  }).limit(10);

  if (matches.length === 1) return { found: true, customer: matches[0] };
  if (matches.length > 1) return { found: false, ambiguous: true, matches };

  // 2. Transliteration-normalized / fuzzy match within the current tenant
  const targetKey = normalizeNameKey(query);
  if (!targetKey) return { found: false, ambiguous: false, matches: [] };

  const allTenantCustomers = await Customer.find({}).limit(200);
  const exactNorm = allTenantCustomers.filter((c) => {
    const ck = normalizeNameKey(c.name);
    return ck === targetKey || ck.split(' ').includes(targetKey);
  });
  if (exactNorm.length === 1) return { found: true, customer: exactNorm[0] };
  if (exactNorm.length > 1) return { found: false, ambiguous: true, matches: exactNorm };

  if (targetKey.length >= 4) {
    const fuzzy = allTenantCustomers.filter((c) => {
      const ck = normalizeNameKey(c.name);
      const firstWord = ck.split(' ')[0] || ck;
      return editDistance(firstWord, targetKey) <= 1 || editDistance(ck, targetKey) <= 1;
    });
    if (fuzzy.length === 1) return { found: true, customer: fuzzy[0] };
    if (fuzzy.length > 1) return { found: false, ambiguous: true, matches: fuzzy };
  }

  return { found: false, ambiguous: false, matches: [] };
}

async function createCustomer({ name, phone, notes = '' }) {
  const cleanPhone = normalizePkPhone(phone);
  if (!isValidPkPhone(cleanPhone)) {
    throw ApiError.unprocessable('Phone number must be exactly 11 digits starting with 03 (e.g. 03001234567)');
  }
  const existing = await Customer.findOne({ phone: cleanPhone });
  if (existing) {
    throw ApiError.conflict('DUPLICATE_RESOURCE', `Customer with phone ${cleanPhone} already exists`);
  }
  return Customer.create({ name: name.trim(), phone: cleanPhone, notes });
}

async function listCustomers() {
  return Customer.find({}).sort({ name: 1 });
}

async function updateStock({ item, quantity, unitPrice, unit = 'unit' }) {
  const name = item.trim();
  const product = await Product.findOneAndUpdate(
    { name: mongoose.trusted({ $regex: `^${escapeRegex(name)}$`, $options: 'i' }) },
    {
      $inc: { stock: quantity },
      $set: { price: unitPrice, unit },
      $setOnInsert: { name },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  return product;
}

async function listProducts() {
  return Product.find({}).sort({ name: 1 });
}

async function createInvoice({ customerId, customerName, amount, item = 'General item', quantity = 1 }) {
  const tenantId = currentTenant();
  const resolved = await resolveCustomer({ customerId, customerName });
  if (!resolved.found) {
    throw ApiError.unprocessable(
      resolved.ambiguous ? 'Multiple customers match this name' : `Customer '${customerName}' not found`
    );
  }
  const customer = resolved.customer;
  const businessName = await getBusinessName(tenantId);
  const invoiceNumber = await nextInvoiceNumber(tenantId);

  const unitPrice = Number((amount / quantity).toFixed(2));
  const invoice = await Invoice.create({
    invoiceNumber,
    customerId: customer._id,
    customerName: customer.name,
    customerPhone: customer.phone,
    businessName,
    items: [{ item, quantity, unitPrice, lineTotal: amount }],
    subtotal: amount,
    discount: 0,
    total: amount,
    paidAmount: 0,
    status: 'unpaid',
    issuedAt: new Date(),
  });

  await Notification.create({
    tenantId,
    businessName,
    customerPhone: customer.phone,
    type: 'invoice',
    title: `New Invoice ${invoiceNumber}`,
    body: `${businessName} sent you an invoice of Rs. ${amount} for ${item}.`,
    amount,
  });

  await invalidateDashboard(tenantId);
  return invoice;
}

// Avoids N+1 problem by embedding customerName/Phone & using populate() in one extra query (not per-row!)
async function listInvoices({ status, limit = 50 } = {}) {
  const filter = {};
  if (status && ['unpaid', 'partly_paid', 'paid'].includes(status)) {
    filter.status = status;
  }
  return Invoice.find(filter)
    .populate('customerId', 'name phone')
    .sort({ issuedAt: -1 })
    .limit(Math.min(Number(limit) || 50, 100));
}

async function recordPayment({ customerId, customerName, invoiceId, amount, method = 'cash' }) {
  const tenantId = currentTenant();
  const resolved = await resolveCustomer({ customerId, customerName });
  if (!resolved.found) {
    throw ApiError.unprocessable(
      resolved.ambiguous ? 'Multiple customers match this name' : `Customer '${customerName}' not found`
    );
  }
  const customer = resolved.customer;
  const businessName = await getBusinessName(tenantId);

  // Settle any unpaid/partly-paid invoice(s), oldest first (or the specified invoice first)
  let remaining = Number(amount) || 0;
  let primaryInvoice = null;
  const settledInvoices = [];

  if (invoiceId) {
    const chosen = await Invoice.findOne({ _id: invoiceId, customerId: customer._id });
    if (chosen && remaining > 0) {
      const owed = Math.max(0, chosen.total - chosen.paidAmount);
      const apply = Math.min(owed, remaining);
      if (apply > 0) {
        chosen.paidAmount += apply;
        chosen.status = computeInvoiceStatus(chosen.total, chosen.paidAmount);
        await chosen.save();
        remaining -= apply;
        primaryInvoice = chosen;
        settledInvoices.push(chosen.invoiceNumber);
      }
    }
  } else {
    const openInvoices = await Invoice.find({
      customerId: customer._id,
      status: mongoose.trusted({ $in: ['unpaid', 'partly_paid'] }),
    }).sort({ issuedAt: 1 });

    for (const inv of openInvoices) {
      if (remaining <= 0) break;
      const owed = Math.max(0, inv.total - inv.paidAmount);
      const apply = Math.min(owed, remaining);
      if (apply > 0) {
        inv.paidAmount += apply;
        inv.status = computeInvoiceStatus(inv.total, inv.paidAmount);
        await inv.save();
        remaining -= apply;
        if (!primaryInvoice) primaryInvoice = inv;
        settledInvoices.push(inv.invoiceNumber);
      }
    }
  }

  // Always record the FULL incoming amount — even if there is no unpaid invoice or extra advance money!
  const isAdvance = !primaryInvoice || remaining > 0;
  const invoiceLabel = settledInvoices.length
    ? remaining > 0
      ? `${settledInvoices.join(', ')} + ADVANCE`
      : settledInvoices.join(', ')
    : 'ADVANCE';

  const payment = await Payment.create({
    invoiceId: primaryInvoice ? primaryInvoice._id : null,
    invoiceNumber: invoiceLabel,
    paymentType: settledInvoices.length ? 'invoice_payment' : 'advance_credit',
    customerId: customer._id,
    customerName: customer.name,
    customerPhone: customer.phone,
    businessName,
    amount,
    method,
    paidAt: new Date(),
  });

  const notifBody = primaryInvoice
    ? `${businessName} received your payment of Rs. ${amount} (${invoiceLabel}${
        primaryInvoice.status ? `, status: ${primaryInvoice.status}` : ''
      }).`
    : `${businessName} received your direct payment of Rs. ${amount} (added to balance).`;

  await Notification.create({
    tenantId,
    businessName,
    customerPhone: customer.phone,
    type: 'payment',
    title: primaryInvoice ? `Payment Received (${invoiceLabel})` : 'Direct Payment Received',
    body: notifBody,
    amount,
  });

  await invalidateDashboard(tenantId);
  return { payment, invoice: primaryInvoice, isAdvance, advanceAmount: remaining };
}

async function applyDiscount({ customerId, customerName, amount }) {
  const tenantId = currentTenant();
  const resolved = await resolveCustomer({ customerId, customerName });
  if (!resolved.found) {
    throw ApiError.unprocessable(
      resolved.ambiguous ? 'Multiple customers match this name' : `Customer '${customerName}' not found`
    );
  }
  const customer = resolved.customer;
  const businessName = await getBusinessName(tenantId);

  const invoice = await Invoice.findOne({ customerId: customer._id }).sort({ issuedAt: -1 });
  if (!invoice) {
    throw ApiError.notFound(`No invoice found for ${customer.name}`);
  }

  const applied = Math.min(amount, invoice.total);
  invoice.discount += applied;
  invoice.total = Math.max(0, invoice.subtotal - invoice.discount);
  invoice.status = computeInvoiceStatus(invoice.total, invoice.paidAmount);
  await invoice.save();

  await Notification.create({
    tenantId,
    businessName,
    customerPhone: customer.phone,
    type: 'discount',
    title: `Discount Applied (${invoice.invoiceNumber})`,
    body: `${businessName} applied Rs. ${applied} discount on invoice ${invoice.invoiceNumber}. New total: Rs. ${invoice.total}.`,
    amount: applied,
  });

  await invalidateDashboard(tenantId);
  return invoice;
}

async function sendReminder({ customerId, customerName, message }) {
  const tenantId = currentTenant();
  const resolved = await resolveCustomer({ customerId, customerName });
  if (!resolved.found) {
    throw ApiError.unprocessable(
      resolved.ambiguous ? 'Multiple customers match this name' : `Customer '${customerName}' not found`
    );
  }
  const customer = resolved.customer;
  const businessName = await getBusinessName(tenantId);

  const unpaid = await Invoice.find({
    customerId: customer._id,
    status: mongoose.trusted({ $in: ['unpaid', 'partly_paid'] }),
  });
  const amountDue = unpaid.reduce((sum, inv) => sum + Math.max(0, inv.total - inv.paidAmount), 0);

  const text =
    message || `Friendly reminder from ${businessName}: your pending balance is Rs. ${amountDue}.`;

  const reminder = await Reminder.create({
    customerId: customer._id,
    customerName: customer.name,
    customerPhone: customer.phone,
    businessName,
    amountDue,
    message: text,
    sentAt: new Date(),
  });

  await Notification.create({
    tenantId,
    businessName,
    customerPhone: customer.phone,
    type: 'reminder',
    title: 'Payment Reminder',
    body: text,
    amount: amountDue,
  });

  return reminder;
}

async function sendNotification({ customerId, customerName, message }) {
  const tenantId = currentTenant();
  const resolved = await resolveCustomer({ customerId, customerName });
  if (!resolved.found) {
    throw ApiError.unprocessable(
      resolved.ambiguous ? 'Multiple customers match this name' : `Customer '${customerName}' not found`
    );
  }
  const customer = resolved.customer;
  const businessName = await getBusinessName(tenantId);

  const notif = await Notification.create({
    tenantId,
    businessName,
    customerPhone: customer.phone,
    type: 'message',
    title: `Message from ${businessName}`,
    body: message,
    amount: 0,
  });

  return { notification: notif, customer };
}

async function recordExpense({ recipient, amount, category = 'general', note = '' }) {
  const tenantId = currentTenant();
  const exp = await Expense.create({
    recipient: recipient.trim(),
    category: (category || 'general').trim(),
    amount,
    note,
    paidAt: new Date(),
  });
  await invalidateDashboard(tenantId);
  return exp;
}

async function listExpenses() {
  return Expense.find({}).sort({ paidAt: -1 }).limit(50);
}

async function listPayments() {
  return Payment.find({}).sort({ paidAt: -1 }).limit(50);
}

async function listReminders() {
  return Reminder.find({}).sort({ sentAt: -1 }).limit(50);
}

async function queryTodaySales() {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const [agg] = await Invoice.aggregate([
    { $match: { issuedAt: { $gte: startOfToday } } },
    { $group: { _id: null, total: { $sum: '$total' }, count: { $sum: 1 } } },
  ]);
  return { todaySales: agg?.total || 0, count: agg?.count || 0 };
}

async function queryPendingDues() {
  const rows = await Invoice.aggregate([
    { $match: { status: { $in: ['unpaid', 'partly_paid'] } } },
    {
      $group: {
        _id: '$customerId',
        customerName: { $first: '$customerName' },
        due: { $sum: { $subtract: ['$total', '$paidAmount'] } },
      },
    },
    { $sort: { due: -1 } },
  ]);
  return {
    totalDue: rows.reduce((s, r) => s + r.due, 0),
    customers: rows.map((r) => ({ customerName: r.customerName, due: r.due })),
  };
}

async function queryBestCustomer() {
  const [top] = await Invoice.aggregate([
    { $group: { _id: '$customerId', customerName: { $first: '$customerName' }, totalSpent: { $sum: '$total' } } },
    { $sort: { totalSpent: -1 } },
    { $limit: 1 },
  ]);
  return top ? { customerName: top.customerName, totalSpent: top.totalSpent } : null;
}

module.exports = {
  resolveCustomer,
  createCustomer,
  listCustomers,
  updateStock,
  listProducts,
  createInvoice,
  listInvoices,
  recordPayment,
  applyDiscount,
  sendReminder,
  sendNotification,
  recordExpense,
  listExpenses,
  listPayments,
  listReminders,
  queryTodaySales,
  queryPendingDues,
  queryBestCustomer,
};
