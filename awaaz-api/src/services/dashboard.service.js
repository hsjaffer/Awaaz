// src/services/dashboard.service.js - Tenant-scoped dashboard summary + 7-day chart with Redis caching (Task 4)
const Invoice = require('../models/Invoice');
const Payment = require('../models/Payment');
const Expense = require('../models/Expense');
const Customer = require('../models/Customer');
const { currentTenant } = require('../tenancy/context');
const { cachedWithMeta, invalidateTenantKey } = require('./cache.service');

const SUMMARY_CACHE_KEY = 'dashboard:summary';
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

async function computeSummary() {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const sevenDaysAgo = new Date(startOfToday);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);

  const [
    todaySalesAgg,
    todayPaymentsAgg,
    todayExpensesAgg,
    allPaymentsAgg,
    allExpensesAgg,
    pendingAgg,
    bestCustomerAgg,
    customerCount,
    invoiceCount,
    sales7d,
    payments7d,
  ] = await Promise.all([
    Invoice.aggregate([
      { $match: { issuedAt: { $gte: startOfToday } } },
      { $group: { _id: null, total: { $sum: '$total' }, count: { $sum: 1 } } },
    ]),
    Payment.aggregate([
      { $match: { paidAt: { $gte: startOfToday } } },
      { $group: { _id: null, collected: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]),
    Expense.aggregate([
      { $match: { paidAt: { $gte: startOfToday } } },
      { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]),
    Payment.aggregate([{ $group: { _id: null, total: { $sum: '$amount' } } }]),
    Expense.aggregate([{ $group: { _id: null, total: { $sum: '$amount' } } }]),
    Invoice.aggregate([
      { $match: { status: { $in: ['unpaid', 'partly_paid'] } } },
      { $group: { _id: null, due: { $sum: { $subtract: ['$total', '$paidAmount'] } }, count: { $sum: 1 } } },
    ]),
    Invoice.aggregate([
      { $group: { _id: '$customerId', name: { $first: '$customerName' }, totalSpent: { $sum: '$total' } } },
      { $sort: { totalSpent: -1 } },
      { $limit: 1 },
    ]),
    Customer.countDocuments({}),
    Invoice.countDocuments({}),
    Invoice.aggregate([
      { $match: { issuedAt: { $gte: sevenDaysAgo } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$issuedAt' } }, total: { $sum: '$total' } } },
    ]),
    Payment.aggregate([
      { $match: { paidAt: { $gte: sevenDaysAgo } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$paidAt' } }, total: { $sum: '$amount' } } },
    ]),
  ]);

  const totalCollected = allPaymentsAgg[0]?.total || 0;
  const totalExpenses = allExpensesAgg[0]?.total || 0;
  const cashBalance = totalCollected - totalExpenses;

  const salesMap = Object.fromEntries(sales7d.map((r) => [r._id, r.total]));
  const payMap = Object.fromEntries(payments7d.map((r) => [r._id, r.total]));
  const last7Days = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(startOfToday);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    last7Days.push({
      date: key,
      label: DAY_NAMES[d.getDay()],
      sales: salesMap[key] || 0,
      collected: payMap[key] || 0,
    });
  }

  return {
    todaySales: todaySalesAgg[0]?.total || 0,
    todayInvoices: todaySalesAgg[0]?.count || 0,
    todayCollected: todayPaymentsAgg[0]?.collected || 0,
    todayPayments: todayPaymentsAgg[0]?.count || 0,
    todayExpenses: todayExpensesAgg[0]?.total || 0,
    totalCollected,
    totalExpenses,
    cashBalance,
    pendingDues: Math.max(0, pendingAgg[0]?.due || 0),
    unpaidInvoices: pendingAgg[0]?.count || 0,
    bestCustomer: bestCustomerAgg[0]
      ? { id: String(bestCustomerAgg[0]._id), name: bestCustomerAgg[0].name, totalSpent: bestCustomerAgg[0].totalSpent }
      : null,
    customerCount,
    invoiceCount,
    last7Days,
    generatedAt: new Date().toISOString(),
  };
}

async function getDashboardSummary() {
  const tenantId = currentTenant();
  return cachedWithMeta(tenantId, SUMMARY_CACHE_KEY, computeSummary, 60);
}

async function invalidateDashboard(tenantId) {
  await invalidateTenantKey(tenantId, SUMMARY_CACHE_KEY);
}

module.exports = { getDashboardSummary, invalidateDashboard, computeSummary };
