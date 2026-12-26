// src/routes/v1/voice.routes.js
const express = require('express');
const ctrl = require('../../controllers/voice.controller');
const { requireAuth, requireRole } = require('../../middleware/auth');
const { voiceLimiter } = require('../../middleware/limiters');
const { uploadAudio } = require('../../middleware/upload');

const router = express.Router();

router.use(requireAuth, requireRole('owner'));

router.get('/catalogue', ctrl.catalogue);
router.get('/tts', ctrl.ttsAudio);
router.get('/commands', ctrl.listHistory);
router.get('/commands/:id', ctrl.getCommand);
router.post('/commands', voiceLimiter, uploadAudio.single('audio'), ctrl.submitCommand);
router.post('/commands/:id/confirm', ctrl.confirmCommand);
router.post('/commands/:id/resolve', ctrl.resolveAmbiguity);
router.post('/commands/:id/cancel', ctrl.cancelCommand);

module.exports = router;
