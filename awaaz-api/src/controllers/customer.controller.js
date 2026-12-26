// src/controllers/customer.controller.js - Customer portal endpoints (cross-business view for own phone ONLY)
// Uses explicit customerPhone filter from verified user account (never from client query params!)
const User = require('../models/User');
const Invoice = require('../models/Invoice');
const Payment = require('../models/Payment');
const Reminder = require('../models/Reminder');
const Notification = require('../models/Notification');
const { runWithTenant } = require('../tenancy/context');
const Business = require('../models/Business');
const ApiError = require('../utils/ApiError');

// Customer portal reads ONLY records matching the logged-in customer's verified phone number.
// Note: We query per business using explicit tenantId lookup so tenantPlugin never fails closed!
async function getCustomerPhone(userId) {
  const user = await User.findById(userId).select('phone');
  if (!user) throw ApiError.notFound('User not found');
  return user.phone;
}

exports.overview = async (req, res) => {
  const phone = await getCustomerPhone(req.user.id);
  const notifications = await Notification.find({ customerPhone: phone }).sort({ createdAt: -1 }).limit(50);
  const tenantIds = [...new Set(notifications.map((n) => n.tenantId))];

  // Also include businesses that might have seeded invoices directly
  const allBusinesses = await Business.find({}).select('_id name');
  const uniqueTenants = [...new Set([...tenantIds, ...allBusinesses.map((b) => b._id.toString())])];

  const invoices = [];
  const payments = [];
  const reminders = [];

  for (const tid of uniqueTenants) {
    await runWithTenant(tid, async () => {
      const [inv, pay, rem] = await Promise.all([
        Invoice.find({ customerPhone: phone }).sort({ issuedAt: -1 }).limit(30),
        Payment.find({ customerPhone: phone }).sort({ paidAt: -1 }).limit(30),
        Reminder.find({ customerPhone: phone }).sort({ sentAt: -1 }).limit(30),
      ]);
      invoices.push(...inv);
      payments.push(...pay);
      reminders.push(...rem);
    });
  }

  invoices.sort((a, b) => new Date(b.issuedAt) - new Date(a.issuedAt));
  payments.sort((a, b) => new Date(b.paidAt) - new Date(a.paidAt));
  reminders.sort((a, b) => new Date(b.sentAt) - new Date(a.sentAt));

  res.json({
    data: {
      phone,
      invoices,
      payments,
      reminders,
      notifications,
      totalDue: invoices.reduce((s, i) => s + Math.max(0, i.total - i.paidAmount), 0),
    },
  });
};

exports.markNotificationRead = async (req, res) => {
  const phone = await getCustomerPhone(req.user.id);
  const notif = await Notification.findOneAndUpdate(
    { _id: req.params.id, customerPhone: phone },
    { read: true },
    { new: true }
  );
  if (!notif) throw ApiError.notFound('Notification not found');
  res.json({ data: notif });
};
