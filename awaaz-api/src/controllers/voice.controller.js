// src/controllers/voice.controller.js
const { z } = require('zod');
const config = require('../config/env');
const VoiceCommand = require('../models/VoiceCommand');
const voiceService = require('../services/voice.service');
const { publishEvent } = require('../events/producer');
const { TOPICS } = require('../events/kafka');
const { emitToTenant, emitToCustomer } = require('../events/socket');
const { voiceCommandsTotal } = require('../monitoring/metrics');
const ApiError = require('../utils/ApiError');
const { ALLOWED_ACTION_TYPES, ACTION_ICONS } = require('../ai/actionCatalogue');
const { LANGUAGE_CODES } = require('../utils/i18n');
const { normalizePkPhone, isValidPkPhone } = require('../utils/phone');

const submitCommandSchema = z.object({
  mockTranscript: z.string().max(600).optional(),
  language: z.enum(LANGUAGE_CODES).optional(),
  durationSec: z.coerce.number().min(0).max(config.maxAudioSeconds).optional(),
  source: z.enum(['audio', 'mock_audio', 'text_inject']).optional(),
});

const resolveSchema = z.object({
  actionIndex: z.number().int().min(0),
  customerId: z.string().optional(),
  newCustomer: z
    .object({
      name: z.string().min(1).max(100),
      phone: z
        .string()
        .transform(normalizePkPhone)
        .refine(isValidPkPhone, 'Phone number must be exactly 11 digits starting with 03 (e.g. 03001234567)'),
    })
    .optional(),
});

function broadcastDomainEvent(tenantId, evt) {
  if (evt.customerPhone) {
    emitToCustomer(evt.customerPhone, 'notification:new', {
      type: evt.eventType,
      ...evt.data,
      at: new Date().toISOString(),
    });
  }
  emitToTenant(tenantId, 'dashboard:updated', { reason: evt.eventType });
}

exports.catalogue = (_req, res) => {
  res.json({
    data: ALLOWED_ACTION_TYPES.map((type) => ({ type, icon: ACTION_ICONS[type] })),
  });
};

// Free multilingual TTS audio proxy so the browser plays real regional-language voice notes
// (Windows Chrome/Edge often lack ur-PK / ps-AF / sd-PK system voices for Web SpeechSynthesis)
const TTS_LANG_MAP = {
  ur: 'ur',
  pa: 'ur',
  bal: 'ur',
  skr: 'ur',
  ps: 'ps',
  sd: 'sd',
  en: 'en',
  hi: 'hi',
  ar: 'ar',
  fa: 'fa',
};

exports.ttsAudio = async (req, res) => {
  const text = String(req.query.text || '').trim().slice(0, 220);
  const lang = String(req.query.lang || 'ur').toLowerCase();
  if (!text) {
    throw ApiError.badRequest('Missing text query parameter');
  }
  const primaryTl = TTS_LANG_MAP[lang] || 'ur';
  const candidates = primaryTl === 'ur' ? ['ur'] : [primaryTl, 'ur'];

  for (const tl of candidates) {
    try {
      const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(text)}`;
      const upstream = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0',
          Referer: 'https://translate.google.com/',
        },
        signal: AbortSignal.timeout(10000),
      });
      if (upstream.ok) {
        const arr = await upstream.arrayBuffer();
        if (arr.byteLength > 200) {
          res.set('Content-Type', 'audio/mpeg');
          res.set('Cache-Control', 'private, max-age=86400');
          return res.send(Buffer.from(arr));
        }
      }
    } catch {
      // try next fallback language
    }
  }

  throw ApiError.serviceUnavailable('TTS_UNAVAILABLE', 'Regional TTS audio is temporarily unavailable');
};

exports.submitCommand = async (req, res) => {
  const input = submitCommandSchema.parse(req.body ?? {});
  const language = input.language || req.user.language || 'ur';
  const audioPath = req.file?.path || null;

  if (!audioPath && !input.mockTranscript) {
    throw ApiError.badRequest('Upload an audio file or provide mockTranscript for mock mode');
  }

  const cmd = await VoiceCommand.create({
    language,
    source: input.source || (audioPath ? 'audio' : 'text_inject'),
    durationSec: input.durationSec || 0,
    status: 'understanding',
    correlationId: req.id,
  });

  emitToTenant(req.user.tenantId, 'command:status', { id: cmd._id.toString(), status: 'listening' });

  // Kafka flow when KAFKA_ENABLED=true
  if (config.kafkaEnabled) {
    const pub = await publishEvent(TOPICS.VOICE_RECEIVED, req.user.tenantId, {
      commandId: cmd._id.toString(),
      audioPath,
      mockTranscript: input.mockTranscript || '',
      language,
    });
    if (!pub.published) {
      // Required by Task 4: If Kafka is down, voice fails clearly while the rest of the API keeps working!
      cmd.status = 'failed';
      cmd.errorReason = 'Event broker (Kafka) is temporarily unavailable';
      await cmd.save();
      voiceService.deleteAudioFile(audioPath);
      throw ApiError.serviceUnavailable(
        'KAFKA_UNAVAILABLE',
        'Voice pipeline is temporarily unavailable because Kafka is down. Other features still work.'
      );
    }
    return res.status(202).json({ data: cmd.toJSON(), mode: 'kafka' });
  }

  // Inline fallback mode when Kafka is disabled (easy local dev & testing)
  const processed = await voiceService.processCommandRecord(cmd._id.toString(), {
    audioPath,
    mockTranscript: input.mockTranscript,
    language,
    emit: emitToTenant,
  });
  voiceCommandsTotal.inc({ status: processed.status });
  res.status(201).json({ data: processed.toJSON(), mode: 'inline' });
};

exports.confirmCommand = async (req, res) => {
  const cmdId = req.params.id;
  if (config.kafkaEnabled) {
    const pub = await publishEvent(TOPICS.COMMAND_CONFIRMED, req.user.tenantId, { commandId: cmdId });
    if (!pub.published) {
      throw ApiError.serviceUnavailable('KAFKA_UNAVAILABLE', 'Kafka is temporarily unavailable');
    }
    return res.status(202).json({ data: { id: cmdId, status: 'confirmed' }, mode: 'kafka' });
  }

  const { command, results } = await voiceService.executeConfirmedCommand(cmdId, {
    emit: emitToTenant,
    onDomainEvent: async (tId, evt) => broadcastDomainEvent(tId, evt),
  });
  voiceCommandsTotal.inc({ status: 'done' });
  res.json({ data: command.toJSON(), results });
};

exports.resolveAmbiguity = async (req, res) => {
  const input = resolveSchema.parse(req.body ?? {});
  const cmd = await voiceService.resolveAmbiguity(req.params.id, input);
  res.json({ data: cmd.toJSON() });
};

exports.cancelCommand = async (req, res) => {
  const cmd = await voiceService.cancelCommand(req.params.id);
  emitToTenant(req.user.tenantId, 'command:status', { id: cmd._id.toString(), status: 'cancelled' });
  res.json({ data: cmd.toJSON() });
};

exports.listHistory = async (req, res) => {
  const commands = await voiceService.listCommands(req.query.limit);
  res.json({ data: commands });
};

exports.getCommand = async (req, res) => {
  const cmd = await VoiceCommand.findById(req.params.id);
  if (!cmd) throw ApiError.notFound('Voice command not found');
  res.json({ data: cmd.toJSON() });
};
