// src/ai/pipeline.js - 4-stage AI pipeline:
// (a) Speech-to-Text (Groq Whisper MIT) -> (b) Translation to English -> (c) Structured Intent JSON -> (d) Strict Zod Validation
// Supports FREE & OPEN-SOURCE tools only: groq (default free tier), ollama (local), huggingface (free tier), mock (offline fallback)
const fs = require('node:fs');
const path = require('node:path');
const config = require('../config/env');
const { getLang } = require('../utils/i18n');
const { validateActions, ALLOWED_ACTION_TYPES } = require('./actionCatalogue');
const { translateToEnglishMock, understandMock } = require('./mockParser');
const { logger } = require('../utils/logger');

const GROQ_BASE = 'https://api.groq.com/openai/v1';

// Secondary free open-source Groq model used automatically if primary hits 429 rate limit
const GROQ_FALLBACK_LLM = 'openai/gpt-oss-20b';

// Whisper language hints keep audio in the right script (avoids hallucinating Icelandic/English words like "HIPAA"!)
const WHISPER_LANG_HINT = {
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

function buildWhisperPrompt(customerNames = []) {
  const base =
    'احمد، بلال، ثنا، علی، حبا، ہبہ، حفصہ، حمزہ، حمنہ، حاشر، حنا، سارہ، امنہ، عثمان، عائشہ، فاطمہ، بل، انوائس، بھیجو، بھیج دو، بارہ ہزار، پانچ ہزار، دو ہزار، پانچ سو، روپے، ادا کیے، ادا کر دیے، دے دیے، وصول، رعایت، ڈسکاؤنٹ، یاد دہانی، اسٹاک، چائے، سلائی مشین، چینی، آٹا، چاول، کپڑا، آج کی فروخت، باقی رقم، نیا گاہک، Hiba has paid، Ahmed paid، Hafsa';
  const extras = customerNames.filter(Boolean).slice(0, 15).join('، ');
  return extras ? `${base}، ${extras}` : base;
}

function stripModelArtifacts(raw) {
  return String(raw || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

function parseJsonLoose(raw) {
  const cleaned = stripModelArtifacts(raw);
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error('Model returned invalid JSON');
  }
}

function normalizeLlmResult(raw) {
  if (!raw || typeof raw !== 'object') return raw;
  const actions = Array.isArray(raw.actions)
    ? raw.actions.map((act) => {
        if (!act || typeof act !== 'object') return act;
        const clean = {};
        for (const [k, v] of Object.entries(act)) {
          if (v === null || v === undefined) continue;
          if ((k === 'amount' || k === 'unitPrice' || k === 'quantity') && typeof v === 'string') {
            const num = Number(v.replace(/[, ]+/g, ''));
            clean[k] = Number.isFinite(num) ? num : v;
          } else {
            clean[k] = v;
          }
        }
        return clean;
      })
    : [];

  return {
    status: raw.status || 'unsupported',
    actions,
    clarification: typeof raw.clarification === 'string' ? raw.clarification : '',
    missingField: typeof raw.missingField === 'string' ? raw.missingField : '',
    confidence: typeof raw.confidence === 'number' ? raw.confidence : Number(raw.confidence) || 0.9,
  };
}

async function callGroqChat({ system, user, jsonMode = false, modelOverride = null }) {
  const candidates = [modelOverride || config.groqLlmModel];
  if (!modelOverride && config.groqLlmModel !== GROQ_FALLBACK_LLM) {
    candidates.push(GROQ_FALLBACK_LLM);
  }

  let lastErr = null;
  for (const model of candidates) {
    const res = await fetch(`${GROQ_BASE}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.groqApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
      signal: AbortSignal.timeout(25000),
    });

    if (res.ok) {
      const data = await res.json();
      return { content: stripModelArtifacts(data?.choices?.[0]?.message?.content || ''), model };
    }

    const errText = await res.text().catch(() => '');
    lastErr = new Error(`Groq HTTP ${res.status} (${model}): ${errText.slice(0, 120)}`);
    if (res.status === 429) {
      logger.warn({ model }, 'Groq model rate limited (429), trying fallback open-source model');
      continue;
    }
    throw lastErr;
  }

  throw lastErr || new Error('Groq chat failed');
}

// Stage (a): Speech-to-Text in the owner's language
async function speechToText({ audioPath, mockTranscript, language, customerNames = [] }) {
  if (mockTranscript && mockTranscript.trim() && !audioPath) {
    return { transcript: mockTranscript.trim(), confidence: 0.95, model: 'text-inject-fallback' };
  }

  if (config.aiMode === 'groq' && config.groqApiKey && audioPath && fs.existsSync(audioPath)) {
    const ext = path.extname(audioPath).toLowerCase() || '.webm';
    const mimeMap = {
      '.webm': 'audio/webm',
      '.ogg': 'audio/ogg',
      '.mp3': 'audio/mpeg',
      '.wav': 'audio/wav',
      '.m4a': 'audio/mp4',
      '.mp4': 'audio/mp4',
      '.aac': 'audio/aac',
    };
    const buffer = fs.readFileSync(audioPath);
    const sttModels = [config.groqSttModel];
    if (config.groqSttModel !== 'whisper-large-v3') sttModels.push('whisper-large-v3');

    for (const sttModel of sttModels) {
      try {
        const form = new FormData();
        form.append('file', new Blob([buffer], { type: mimeMap[ext] || 'audio/webm' }), path.basename(audioPath));
        form.append('model', sttModel);
        form.append('temperature', '0');
        form.append('prompt', buildWhisperPrompt(customerNames));
        if (WHISPER_LANG_HINT[language]) {
          form.append('language', WHISPER_LANG_HINT[language]);
        }

        logger.info(
          { bytes: buffer.length, ext, model: sttModel, langHint: WHISPER_LANG_HINT[language] || 'auto' },
          'Sending audio to Groq Whisper'
        );

        const res = await fetch(`${GROQ_BASE}/audio/transcriptions`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${config.groqApiKey}` },
          body: form,
          signal: AbortSignal.timeout(30000),
        });
        if (res.ok) {
          const data = await res.json();
          const text = (data?.text || '').trim();
          logger.info({ model: `groq/${sttModel}`, chars: text.length, preview: text.slice(0, 60) }, 'Whisper STT response');
          if (text && text.length >= 2) {
            if (isWhisperHallucination(text, language) && sttModel !== sttModels[sttModels.length - 1]) {
              logger.warn({ model: sttModel, preview: text.slice(0, 40) }, 'Whisper hallucinated, retrying with fallback model');
              continue;
            }
            return { transcript: text, confidence: 0.92, model: `groq/${sttModel}` };
          }
          logger.warn({ model: sttModel }, 'Whisper returned empty transcript, trying next STT model');
        } else {
          const errBody = await res.text().catch(() => '');
          logger.warn({ model: sttModel, status: res.status, body: errBody.slice(0, 200) }, 'Groq Whisper STT failed, trying fallback');
        }
      } catch (err) {
        logger.warn({ model: sttModel, err: err.message }, 'Groq Whisper STT error, trying fallback');
      }
    }
  }

  if (mockTranscript && mockTranscript.trim()) {
    return { transcript: mockTranscript.trim(), confidence: 0.85, model: 'browser-stt-backup' };
  }

  if (config.aiMode === 'huggingface' && config.hfApiToken && audioPath && fs.existsSync(audioPath)) {
    const audioBuffer = fs.readFileSync(audioPath);
    const res = await fetch(`https://api-inference.huggingface.co/models/${config.hfSttModel}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.hfApiToken}`,
        'Content-Type': 'audio/webm',
      },
      body: audioBuffer,
      signal: AbortSignal.timeout(25000),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.text) {
        return { transcript: data.text.trim(), confidence: 0.88, model: `hf/${config.hfSttModel}` };
      }
    }
    logger.warn({ status: res.status }, 'HF STT failed, falling back to mock');
  }

  return {
    transcript: '',
    confidence: 0.1,
    model: `fallback-stt-${language}`,
  };
}

function buildCombinedPrompt(language, customerNames = []) {
  const langInfo = getLang(language);
  const namesHint = customerNames.length
    ? `Known customer names in this shop: ${customerNames.join(', ')}. STRICT RULE: Only match a known customer if the spoken name is unmistakably the SAME name (e.g., "احمد"/"Ahmad" -> "Ahmed"). NEVER substitute a DIFFERENT existing customer just because it starts with the same letter or sounds vaguely similar (e.g. NEVER change "حفصہ"/"حقصہ"/"Hafsa" to "Hashir", NEVER change "Hamza" to "Hamna", NEVER change "Hina" to "Hiba"). Transliterate the EXACT spoken name (e.g. "حفصہ"/"حقصہ" -> "Hafsa") so the app can ask whether to add that new customer.`
    : 'Common Pakistani names include: Ahmed, Bilal, Sana, Hiba, Hafsa, Hamza, Hamna, Hashir, Amina, Ali, Usman, Ayesha, Fatima, Raza, Hassan, Zain.';

  return `You are a multilingual translator and strict intent parser for a Pakistani small-business voice ledger app.
Perform TWO steps in ONE JSON response:
- Stage (b): Translate the spoken command from ANY Pakistani regional language (Urdu, Punjabi, Pashto, Balochi, Sindhi, Saraiki, Roman Urdu, or English) into concise English in "englishText".
- Stage (c): Extract structured action(s) into "actions".

Allowed action types ONLY:
- {"type":"CREATE_INVOICE","customerName":string,"amount":positive number,"item":string (default "General item"),"quantity":positive int (default 1)}
- {"type":"RECORD_PAYMENT","customerName":string,"amount":positive number,"method":"cash"|"bank"|"jazzcash"|"easypaisa"|"other" (default "cash")}
- {"type":"RECORD_EXPENSE","recipient":string,"amount":positive number,"category":string (default "general")}
- {"type":"APPLY_DISCOUNT","customerName":string,"amount":positive number}
- {"type":"UPDATE_STOCK","item":string,"quantity":positive int,"unitPrice":number,"unit":string (default "unit")}
- {"type":"CREATE_CUSTOMER","name":string,"phone":string (MUST be 11 digits starting with 03)}
- {"type":"SEND_REMINDER","customerName":string}
- {"type":"SEND_NOTIFICATION","customerName":string,"message":string}
- {"type":"QUERY_TODAY_SALES"}
- {"type":"QUERY_PENDING_DUES"}
- {"type":"QUERY_BEST_CUSTOMER"}

Return ONLY valid JSON:
{"englishText":string,"status":"ready"|"needs_clarification"|"unsupported"|"low_confidence","actions":[...],"clarification":string,"missingField":string,"confidence":number}

CRITICAL Rules:
1. NEVER invent action types outside: ${ALLOWED_ACTION_TYPES.join(', ')}.
2. ${namesHint}
3. PAYMENT vs INVOICE vs EXPENSE vs NOTIFICATION (DO NOT MIX UP!):
   - If a CUSTOMER paid, gave, sent, or transferred money to the owner ("Hiba has paid 200", "Ahmed sent me 2000", "received 2000 from Ahmed", "احمد نے 2000 روپے بھیجے", "ادا کیے", "دتے", "ڏنا", "ورکړل") -> RECORD_PAYMENT! This ADDS money to the owner's wallet balance even if there is no unpaid invoice.
   - If the OWNER paid an expense/rent/bill/supplier ("I paid 3000 for electricity bill", "paid 5000 rent", "send 2000 to supplier Ali", "کرایہ دیا", "بجلی کا بل دیا") -> RECORD_EXPENSE!
   - If the OWNER adds inventory/products/packets/bags/stock ("Add 50 packets of tea at Rs. 400", "چائے کے 20 پیکٹ 400 روپے") -> UPDATE_STOCK! NEVER classify tea/sugar/flour/rice/oil/packets/bags/stock as RECORD_EXPENSE!
   - If the OWNER wants to send a bill/invoice to a customer ("Send an invoice/bill of X to Ahmed", "احمد کو 12 ہزار روپے بھیج دو") -> CREATE_INVOICE!
   - If the OWNER wants to send a custom message/notification to a customer ("Tell Ahmed his order is ready", "Notify Bilal that parcel arrived") -> SEND_NOTIFICATION!
   - If reminding about pending dues -> SEND_REMINDER!
   - Use APPLY_DISCOUNT for discount / off / riayat / رعایت / معاف / کم کرو.
4. ONLY customerName and amount are required for CREATE_INVOICE, RECORD_PAYMENT, and APPLY_DISCOUNT. NEVER ask for item, quantity, or payment method if omitted.
5. Handle self-corrections: always use the FINAL corrected amount (e.g. "500, no make it 600" -> 600).
6. Handle multiple actions in one sentence inside "actions".
7. Only return status="needs_clarification" when amount or customer name (or 11-digit phone for CREATE_CUSTOMER) is genuinely missing. If the owner names ANY customer (EVEN one NOT in the known customer list, such as "Hashir" / "حاشر"), ALWAYS return status="ready" with that customerName inside "actions" — NEVER refuse or ask for clarification because the app will prompt the owner inline to add that new customer and their phone number. Write "clarification" strictly in ${langInfo.name} (${langInfo.nativeName}) script.
8. For unrelated/impossible requests (weather, flights, jokes), return status="unsupported", actions=[], with an honest refusal strictly in ${langInfo.name} (${langInfo.nativeName}) script.
9. Convert customer names into capitalized English letters (e.g. "Hiba", "Ahmed", "Bilal", "Sana", "Amina").`;
}

// Stage (b): Translation fallback (Ollama / Mock)
async function translateToEnglish({ transcript, language }) {
  const langName = getLang(language).name;
  if (config.aiMode === 'ollama') {
    try {
      const res = await fetch(`${config.ollamaUrl}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: config.ollamaModel,
          stream: false,
          prompt: `Translate this ${langName} small-shopkeeper voice command into clear English. Return ONLY the English sentence:\n"${transcript}"`,
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.response) return { englishText: data.response.trim(), model: `ollama/${config.ollamaModel}` };
      }
    } catch (err) {
      logger.warn({ err: err.message }, 'Ollama translation unavailable, falling back to mock');
    }
  }
  return { englishText: translateToEnglishMock(transcript), model: 'mock-translator' };
}

// Stage (c): Intent fallback (Ollama / Mock)
async function understandIntent({ englishText, language }) {
  if (config.aiMode === 'ollama') {
    try {
      const res = await fetch(`${config.ollamaUrl}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: config.ollamaModel,
          prompt: `${buildCombinedPrompt(language)}\n\nCommand: "${englishText}"`,
          stream: false,
          format: 'json',
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (res.ok) {
        const data = await res.json();
        return parseJsonLoose(data.response);
      }
    } catch (err) {
      logger.warn({ err: err.message }, 'Ollama intent parser unavailable, falling back to mock');
    }
  }
  return understandMock(englishText, language);
}

// Guard against Whisper silence/noise hallucinations (e.g. "موسیقی", Korean/Icelandic/Cyrillic gibberish)
function isWhisperHallucination(text, language) {
  const t = String(text || '').trim();
  if (!t || t.length < 3) return true;
  if (/^[\s.,!?۔،\-–—*()[\]]+$/.test(t)) return true;
  if (/^(?:موسیقی|میوزک|music|thank you|thanks for watching|subtitles|bye|hello|okay|ok|you|\.\.\.)$/i.test(t)) {
    return true;
  }
  if (/^\[?\s*(?:music|applause|laughter|silence|noise|inaudible)\s*\]?$/i.test(t)) return true;
  // Unexpected CJK / Korean Hangul / Cyrillic characters when speaking Pakistani languages
  if (['ur', 'pa', 'ps', 'bal', 'sd', 'skr', 'hnd'].includes(language) && /[가-힣\u3040-\u30ff\u4e00-\u9fff\u0400-\u04ff]/.test(t)) {
    return true;
  }
  // Icelandic/Nordic/heavy Latin diacritic gibberish hallucinated on low-volume Urdu audio
  if (['ur', 'pa', 'ps', 'bal', 'sd', 'skr', 'hnd'].includes(language) && /[ýðþöæøåéíóúáàèìòù]/i.test(t)) {
    return true;
  }
  return false;
}

// Stage (d): Strict schema validation — NEVER trust or execute unvalidated model output
async function runVoicePipeline({ audioPath, mockTranscript, language = 'ur', customerNames = [] }) {
  const stt = await speechToText({ audioPath, mockTranscript, language, customerNames });
  const lang = getLang(language);

  if (!stt.transcript || stt.confidence < 0.35 || isWhisperHallucination(stt.transcript, language)) {
    logger.warn({ transcript: (stt.transcript || '').slice(0, 60), language }, 'Blocked unclear audio or Whisper hallucination');
    return {
      transcript: stt.transcript || '',
      englishText: '',
      confidence: 0.2,
      status: 'low_confidence',
      actions: [],
      clarification: lang.labels.lowConfidence,
      missingField: '',
      models: { stt: stt.model },
    };
  }

  let englishText = '';
  let translatorModel = 'mock-translator';
  let intentModel = 'mock-parser';
  let rawResult = null;

  // Single combined Groq call (50% fewer tokens/requests -> dramatically fewer 429s + auto fallback model!)
  if (config.aiMode === 'groq' && config.groqApiKey) {
    try {
      const { content, model } = await callGroqChat({
        system: buildCombinedPrompt(language, customerNames),
        user: `Owner UI language: ${lang.name} (${lang.nativeName})\nSpoken transcript: "${stt.transcript}"`,
        jsonMode: true,
      });
      const parsed = parseJsonLoose(content);
      englishText = typeof parsed.englishText === 'string' && parsed.englishText.trim()
        ? parsed.englishText.trim()
        : stt.transcript;
      translatorModel = `groq/${model}`;
      intentModel = `groq/${model}`;
      rawResult = parsed;
    } catch (err) {
      logger.warn({ err: err.message }, 'Groq combined translate+intent unavailable, falling back to mock');
    }
  }

  if (!rawResult) {
    const tr = await translateToEnglish({ transcript: stt.transcript, language });
    englishText = tr.englishText;
    translatorModel = tr.model;
    rawResult = await understandIntent({ englishText, language });
    intentModel = config.aiMode === 'ollama' ? `ollama/${config.ollamaModel}` : 'mock-parser';
  }

  let validated = validateActions(normalizeLlmResult(rawResult));

  // If LLM output failed Zod validation OR falsely marked a valid regional command unsupported,
  // try our deterministic multilingual parser before refusing honestly.
  if (
    !validated.success ||
    (validated.data.status === 'unsupported' && rawResult && translatorModel.startsWith('groq/'))
  ) {
    const trMock = translateToEnglishMock(stt.transcript);
    const mockRaw = understandMock(trMock, language);
    const mockVal = validateActions(mockRaw);
    if (mockVal.success && mockVal.data.status === 'ready') {
      logger.info({ transcript: stt.transcript.slice(0, 50) }, 'Recovered valid command via deterministic multilingual parser');
      englishText = trMock;
      translatorModel = 'mock-translator-recovery';
      intentModel = 'mock-parser-recovery';
      validated = mockVal;
    }
  }

  if (!validated.success) {
    logger.warn({ issues: validated.error.issues }, 'AI output failed strict schema validation');
    return {
      transcript: stt.transcript,
      englishText,
      confidence: 0.3,
      status: 'unsupported',
      actions: [],
      clarification: lang.labels.cannotDo,
      missingField: '',
      models: { stt: stt.model, translator: translatorModel, intent: intentModel },
    };
  }

  return {
    transcript: stt.transcript,
    englishText,
    confidence: validated.data.confidence,
    status: validated.data.status,
    actions: validated.data.actions,
    clarification: validated.data.clarification,
    missingField: validated.data.missingField,
    models: {
      stt: stt.model,
      translator: translatorModel,
      intent: intentModel,
      validator: 'zod-v3',
    },
    schemaValidated: true,
  };
}

module.exports = { runVoicePipeline, speechToText, translateToEnglish, understandIntent };
