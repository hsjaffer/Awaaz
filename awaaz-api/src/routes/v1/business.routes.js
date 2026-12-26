// src/routes/v1/business.routes.js
const express = require('express');
const ctrl = require('../../controllers/business.controller');
const { requireAuth, requireRole } = require('../../middleware/auth');

const router = express.Router();

router.use(requireAuth, requireRole('owner'));

router.get('/summary', ctrl.summary);
router.get('/customers', ctrl.listCustomers);
router.post('/customers', ctrl.createCustomer);
router.get('/products', ctrl.listProducts);
router.post('/products', ctrl.updateStock);
router.get('/invoices', ctrl.listInvoices);
router.post('/invoices', ctrl.createInvoice);
router.get('/payments', ctrl.listPayments);
router.post('/payments', ctrl.recordPayment);
router.get('/expenses', ctrl.listExpenses);
router.get('/reminders', ctrl.listReminders);
router.post('/reminders', ctrl.sendReminder);
router.get('/audit', ctrl.listAudit);

module.exports = router;
