// src/routes/v1/auth.routes.js
const express = require('express');
const ctrl = require('../../controllers/auth.controller');
const { requireAuth, requireRole } = require('../../middleware/auth');
const { otpLimiter } = require('../../middleware/limiters');
const { uploadAudio } = require('../../middleware/upload');

const router = express.Router();

router.get('/languages', ctrl.languages);
router.post('/otp/request', otpLimiter, ctrl.requestOtp);
router.post('/otp/verify', otpLimiter, ctrl.verifyOtp);
router.post('/refresh', ctrl.refresh);
router.post('/logout', ctrl.logout);
router.get('/me', requireAuth, ctrl.me);
router.patch('/language', requireAuth, ctrl.updateLanguage);
router.post('/onboarding', requireAuth, requireRole('owner'), ctrl.onboarding);
router.post('/transcribe', requireAuth, requireRole('owner'), uploadAudio.single('audio'), ctrl.transcribeName);

module.exports = router;
