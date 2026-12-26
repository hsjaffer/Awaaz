// src/routes/v1/customer.routes.js
const express = require('express');
const ctrl = require('../../controllers/customer.controller');
const { requireAuth, requireRole } = require('../../middleware/auth');

const router = express.Router();

router.use(requireAuth, requireRole('customer'));

router.get('/overview', ctrl.overview);
router.patch('/notifications/:id/read', ctrl.markNotificationRead);

module.exports = router;
