// src/ai/mockParser.js - Upgraded multilingual voice command parser
// Supports Urdu, Punjabi, Pashto, Balochi, Sindhi, Saraiki, Hindko, Hindi, Arabic, Persian, Roman Urdu & English!
// Handles spoken number words, self-corrections, multi-action sentences, missing fields & unsupported requests.
const { getLang } = require('../utils/i18n');

function normalizeDigits(text) {
  return String(text)
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[०-९]/g, (d) => String('०१२३४५६७८९'.indexOf(d)));
}

function replaceSpokenNumbers(input) {
  let text = input;
  const units = [
    [/پچاس|पचास|pachas|fifty/gi, 50],
    [/چالیس|चालीस|chalis|forty/gi, 40],
    [/تیس|तीस|tees|thirty/gi, 30],
    [/بیس|बीस|bees|twenty/gi, 20],
    [/پندرہ|पंद्रह|pandra|fifteen/gi, 15],
    [/بارہ|باراں|बारह|barah|twelve/gi, 12],
    [/دس|दस|das|ten/gi, 10],
    [/نو|नौ|nau|nine/gi, 9],
    [/آٹھ|आठ|aath|eight/gi, 8],
    [/سات|सात|saat|seven/gi, 7],
    [/چھ|छह|chay|cheh|six/gi, 6],
    [/پانچ|पांच|paanch|panch|five/gi, 5],
    [/چار|चार|chaar|char|four/gi, 4],
    [/تین|تن|तीन|teen|three/gi, 3],
    [/دو|دوه|दो|do|two/gi, 2],
    [/ایک|یک|एक|aik|ek|one/gi, 1],
  ];

  for (const [pat, n] of units) {
    text = text.replace(new RegExp(`(?:${pat.source})\\s*(?:ہزار|هزار|زره|हज़ार|हजार|hazar|hazaar|thousand)`, 'gi'), ` ${n * 1000} `);
    text = text.replace(new RegExp(`(?:${pat.source})\\s*(?:سو|सौ|sau|hundred)`, 'gi'), ` ${n * 100} `);
  }

  text = text.replace(/(\d+)\s*(?:ہزار|هزار|زره|हज़ार|हजार|hazar|hazaar|thousand)/gi, (_m, d) => ` ${Number(d) * 1000} `);
  text = text.replace(/(\d+)\s*(?:سو|सौ|sau|hundred)/gi, (_m, d) => ` ${Number(d) * 100} `);

  return text;
}

const PHRASE_MAP = [
  [/آج\s*(?:کی|دی)?\s*(?:فروخت|کمائی|سیل|سودا|وکائی)|اج\s*(?:دی|کنی|کتنی)?\s*(?:فروخت|کمائی|سیل|وکائی)|اڄ\s*(?:جی|دی|ڪيتري|کتنی)?\s*(?:وڪری|وڪري|وکائی)|نن\s*(?:څومره)?\s*(?:خرڅلاو)|مروچی\s*(?:چنچو)?\s*سودا|کتنی\s*سیل|کتنی\s*فروخت|aaj\s*(?:ki|kitni)?\s*(?:sale|sell|sales|kamai|farokht)|आज\s*की\s*बिक्री|مبيعات\s*اليوم|فروش\s*امروز/gi, 'today sales'],
  [/کس\s*کس\s*کے\s*پیسے\s*باقی|پیسے\s*باقی|باقی\s*رقم|باقی\s*پیسے|پشت\s*کپتگیں\s*زر|پاتې\s*پیسې|باقي\s*رقم|kis\s*(?:ke|ka)?\s*(?:paise\s*)?(?:baqi|baki|pending|udhar)|बकाया|الديون\s*المستحقة|بدهی/gi, 'pending dues'],
  [/بہترین\s*گاہک|سب\s*سے\s*اچھا\s*گاہک|بهترین\s*مشتری|أفضل\s*عميل|behtareen\s*(?:customer|gahak)|best\s*gahak/gi, 'best customer'],
  [/نیا\s*گاہک|نواں\s*گاہک|نوی\s*پیرودونکی|نئون\s*گراهڪ|نوکیں\s*گاہک|नया\s*ग्राहक|عميل\s*جديد|مشتری\s*جدید|naya\s*(?:customer|gahak)/gi, 'new customer'],

  // Customer names BEFORE short words like بل (so بلال is never turned into "invoice ال"!)
  [/احمد|احمدءَ|अहमद|أحمد/gi, 'Ahmed'],
  [/حاشر|هاشر|حشر/gi, 'Hashir'],
  [/بلال|बिलाल/gi, 'Bilal'],
  [/ثنا|سنا|सना|سناء/gi, 'Sana'],
  [/علی|अली|علي/gi, 'Ali'],
  [/عمر|उमर/gi, 'Omar'],
  [/رضا|रज़ा/gi, 'Raza'],
  [/عائشہ|آیشا|आयशा|عائشة/gi, 'Ayesha'],
  [/فاطمہ|फातिमा|فاطمة/gi, 'Fatima'],
  [/عثمان|उस्मान/gi, 'Usman'],
  [/حسن|हसन/gi, 'Hassan'],
  [/زین|ज़ैन/gi, 'Zain'],
  [/کامران|कामरान/gi, 'Kamran'],

  [/(?<=^|\s)(?:بل|رسید|انوائس|بلءَ|بلُ|बिल|فاتورة|صورتحساب|rasid|raseed|parchi)(?=\s|$|[۔،,!?.])/gi, 'invoice'],
  [/بھیجو|بھیج\s*دو|بنا\s*دو|بناؤ|گھل|موکل|واستہ|وليږئ|لیږئ|भेजो|بनाओ|أرسل|بفرست|bhejo|bhej\s*do|bana\s*do|banao/gi, 'send'],
  // Expenses (electricity/rent/salary/utilities) BEFORE invoice so "بجلی کا بل" becomes RECORD_EXPENSE!
  [/بجلی\s*(?:کا|کے|دا|دی)?\s*(?:بل)?|bijli\s*(?:ka|ke|da)?\s*(?:bill)?/gi, 'electricity expense'],
  [/کرایہ|کرایے|kiraya/gi, 'rent expense'],
  [/تنخواہ|تنخواہیں|tankhwah/gi, 'salary expense'],

  // Tea/chai BEFORE short words like نه so Sindhi چانهه never turns into "tea no make it"!
  [/چانهه|چایو|چائے|چاه|چاء|چا|चाय|شاي|چای|chai/gi, 'tea'],

  [/پیغام|سنیہا|پيغام|کلوہ|message|msg/gi, 'notify message'],
  [/آرڈر\s*تیار\s*ہے|order\s*ready/gi, 'order is ready'],

  [/ادا\s*کیے|ادا\s*ڪيا|ادا\s*کر|وصول\s*ہوئے|ملے|پیسے\s*دیے|پیسے\s*بھیجے|بھیجے\s*ہیں|بھیج\s*دیے|ٹرانسفر|جما\s*کیے|دیے|دیتے|دتے|ݙتے\s*ہن|ݙتے|پیسې\s*ورکړې|ورکړل|راولیږل|راولیږلې|ڏنا|ڏنو|موڪليا|دات|داتگ|जमा|दिए|دفع|پرداخت|diye|diya|bheje|bheja|sent\s*(?:me|money)?|ada\s*kiya|wusool|milay|transferred/gi, 'paid'],
  [/رعایت|ڈسکاؤنٹ|کم\s*کرو|معاف|کسر|چھوڑ|छूट|خصم|تخفیف|riayat|kam\s*karo|chhor\s*do/gi, 'discount'],
  [/یاد\s*دہانی|یاد\s*کرواؤ|یاد\s*دلاؤ|ریمائنڈر|یادونه|ياد\s*ڏياريو|یاد\s*ݙواؤ|याद\s*दिलाओ|تذكير|یادآوری|yaad\s*dilao|yaad\s*dehani/gi, 'remind'],
  [/اسٹاک|مال|شامل\s*کرو|شامل\s*ڪريو|ڈال\s*دو|پیکٹ|پيڪيٽ|کڅوړې|بوری|स्टॉक|مخزون|موجودی|maal\s*daalo|packet|packets|bori|shamil\s*karo/gi, 'stock'],
  [/گاہک|پیرودونکی|گراهڪ|ग्राहक|عميل|مشتری|gahak/gi, 'customer'],

  [/(?<=^|\s)(?:نہیں\s*بلکہ|نہیں\s*اسے|نہیں|بلکہ|نہ|نه|नहीं|بل|balkay|nahi\s*make\s*it|nahi\s*balkay|nahi)(?=\s|$|[۔،,!?.])/gi, 'no make it'],

  [/سلائی\s*مشین|سلائ\s*مشین|सिलाई\s*मशीन|silai\s*machine/gi, 'sewing machine'],
  [/چینی|کھنڈ|चीनी|سكر|شکر|cheeni/gi, 'sugar'],
  [/آٹا|اٽو|आटा|دقيق|آرد|aata/gi, 'flour'],
  [/کپڑا|کپڑے|कपड़ा|قماش|پارچه|kapra|kapray/gi, 'cloth'],
  [/چاول|चावल|أرز|برنج|chawal/gi, 'rice'],
  [/تیل|तेल|زيت|روغن|tail/gi, 'oil'],
  [/سیمنٹ|सीमेंट/gi, 'cement'],

  [/روپے|روپیه|روپیا|روپۍ|رپيا|افغانی|रुपये|रुपए|ريال|تومان|rupay|rupees|rupaiya|\brs\.?(?=\s|\d|$)/gi, 'Rs.'],
  [/\s+(?:کو|نوں|کوں|کي|کی|ته|تے|دا|کا|کے|دی)\s+/gi, ' '],
  [/\s+(?:اور|تے|او|۽|और|و)\s+/gi, ' and '],

  [/موسم|فلائٹ|ٹکٹ|گانا|لطیفہ|کرکٹ|خبریں|فلم|ای\s*میل|मौसम|टिकट|गाना|चुटकुला|mausam|gana|lateefa/gi, 'unsupported_topic'],
];

function translateToEnglishMock(rawText) {
  let text = normalizeDigits(rawText).trim();
  text = replaceSpokenNumbers(text);
  for (const [pattern, replacement] of PHRASE_MAP) {
    text = text.replace(pattern, ` ${replacement} `);
  }
  return text.replace(/Rs\.\s*\./g, 'Rs.').replace(/\s+/g, ' ').trim();
}

function extractCorrectedAmount(text) {
  const correctionMatch = text.match(
    /(?:no\s*,?\s*(?:make\s+it|change\s+(?:it\s+)?to)|actually|instead|sorry|correction)\s*(?:rs\.?|pkr)?\s*([\d,]+(?:\.\d+)?)/i
  );
  if (correctionMatch) {
    return Number(correctionMatch[1].replace(/,/g, ''));
  }

  const withoutPhones = text.replace(/03\d{2}[-\s]?\d{7}/g, '');
  const rsMatches = [...withoutPhones.matchAll(/(?:rs\.?|pkr)\s*([\d,]+(?:\.\d+)?)/gi)];
  if (rsMatches.length) {
    return Number(rsMatches[rsMatches.length - 1][1].replace(/,/g, ''));
  }

  const beforeRs = [...withoutPhones.matchAll(/([\d,]+(?:\.\d+)?)\s*(?:rs\.?|pkr)/gi)];
  if (beforeRs.length) {
    return Number(beforeRs[beforeRs.length - 1][1].replace(/,/g, ''));
  }

  const numMatches = [...withoutPhones.matchAll(/\b([\d]{2,}(?:,\d{3})*(?:\.\d+)?)\b/g)];
  if (numMatches.length) {
    return Number(numMatches[numMatches.length - 1][1].replace(/,/g, ''));
  }

  return null;
}

function extractCustomerName(text) {
  const known = text.match(
    /\b(Ahmed|Ahmad|Hashir|Bilal|Sana|Ali|Omar|Raza|Usman|Ayesha|Fatima|Hassan|Zain|Kamran|Farhan|Hamza|Usama|Sara|Hina|Zara|Hiba|Amina)\b/i
  );
  if (known) return known[1][0].toUpperCase() + known[1].slice(1).toLowerCase();

  const skip = [
    'the', 'new', 'his', 'her', 'about', 'pending', 'last', 'bill', 'invoice',
    'payment', 'stock', 'send', 'add', 'paid', 'today', 'sales', 'order', 'ready',
    'tea', 'sugar', 'flour', 'cloth', 'rice', 'oil', 'cement', 'make', 'give',
    'main', 'mein', 'aaj', 'aj', 'bijli', 'rent', 'salary', 'expense', 'please',
  ];

  // Subject before paid/sent/gave (e.g., "Ahmad paid Rs. 500 today", "Hashir sent 700")
  const paidMatch = text.match(/\b([A-Za-z]{3,20})\s+(?:has\s+)?(?:paid|sent|gave|transferred)\b/i);
  if (paidMatch) {
    const word = paidMatch[1];
    if (!skip.includes(word.toLowerCase())) {
      return word[0].toUpperCase() + word.slice(1).toLowerCase();
    }
  }

  // Roman Urdu / Punjabi / Sindhi / Pashto / Saraiki postpositions (e.g., "Hashir ko 700 ka bill send karo")
  const postMatch = text.match(/\b([A-Za-z]{3,20})\s+(?:ko|nu|ne|kun|khe|ta|koon)\b/i);
  if (postMatch) {
    const word = postMatch[1];
    if (!skip.includes(word.toLowerCase())) {
      return word[0].toUpperCase() + word.slice(1).toLowerCase();
    }
  }

  const toMatch = text.match(/(?:to|for|customer|add|remind|tell|notify)\s+(?:mr\.?\s+|ms\.?\s+|mrs\.?\s+)?([A-Z][a-z]{2,20})/i);
  if (toMatch) {
    const word = toMatch[1];
    if (!skip.includes(word.toLowerCase())) {
      return word[0].toUpperCase() + word.slice(1).toLowerCase();
    }
  }
  return null;
}

function extractItem(text) {
  const itemMatch = text.match(
    /\b(sewing machine|tea|sugar|flour|cloth|rice|oil|milk|shirt|suit|shoes|cement|bricks|product)\b/i
  );
  if (itemMatch) return itemMatch[1].toLowerCase();

  const forMatch = text.match(/for\s+(?:the\s+)?([a-z][a-z\s]{2,30}?)(?:\s+(?:he|she|bought|and|,|\.)|$)/i);
  if (forMatch) return forMatch[1].trim();

  return 'General item';
}

function extractPhone(text) {
  const m = text.match(/(03\d{2}[-\s]?\d{7})/);
  return m ? m[1].replace(/[-\s]/g, '') : null;
}

function parseClause(clause, langCode) {
  const lang = getLang(langCode);
  const lower = clause.toLowerCase();

  if (/unsupported_topic|weather|flight|ticket|music|song|joke|cricket|news|movie|recipe|email/i.test(lower)) {
    return { unsupported: true };
  }

  if (/how much.*(sell|sold|sale)|today'?s?\s+sales|sales\s+today|today\s+sales/i.test(lower)) {
    return { action: { type: 'QUERY_TODAY_SALES' } };
  }
  if (/who.*owes|pending\s+dues|unpaid/i.test(lower)) {
    return { action: { type: 'QUERY_PENDING_DUES' } };
  }
  if (/best\s+customer|top\s+customer/i.test(lower)) {
    return { action: { type: 'QUERY_BEST_CUSTOMER' } };
  }

  if (/new\s+customer|add\s+(?:a\s+)?customer/i.test(lower)) {
    const name = extractCustomerName(clause);
    const phone = extractPhone(clause);
    if (!name) return { missing: 'customer', message: lang.labels.missingCustomer };
    if (!phone) return { missing: 'phone', message: 'Please provide customer phone number (e.g. 03001234567).' };
    return { action: { type: 'CREATE_CUSTOMER', name, phone } };
  }

  if (/discount|\boff\b|reduce/i.test(lower)) {
    const customerName = extractCustomerName(clause);
    const amount = extractCorrectedAmount(clause);
    if (!customerName) return { missing: 'customer', message: lang.labels.missingCustomer };
    if (!amount) return { missing: 'amount', message: lang.labels.missingAmount };
    return { action: { type: 'APPLY_DISCOUNT', customerName, amount } };
  }

  if (/remind|reminder/i.test(lower)) {
    const customerName = extractCustomerName(clause);
    if (!customerName) return { missing: 'customer', message: lang.labels.missingCustomer };
    return { action: { type: 'SEND_REMINDER', customerName } };
  }

  if (/notify|message|tell\s+[a-z]+/i.test(lower) && !/invoice|bill/i.test(lower)) {
    const customerName = extractCustomerName(clause);
    if (!customerName) return { missing: 'customer', message: lang.labels.missingCustomer };
    return { action: { type: 'SEND_NOTIFICATION', customerName, message: clause.trim() } };
  }

  if (/\b(?:expense|rent|electricity|utility|salary|supplier)\b/i.test(lower)) {
    const amount = extractCorrectedAmount(clause);
    if (!amount) return { missing: 'amount', message: lang.labels.missingAmount };
    const cat = /rent/i.test(lower)
      ? 'rent'
      : /electricity|utility/i.test(lower)
        ? 'utilities'
        : /salary/i.test(lower)
          ? 'salary'
          : 'supplier';
    const recipient = cat === 'utilities' ? 'electricity bill' : cat;
    return { action: { type: 'RECORD_EXPENSE', recipient, amount, category: cat } };
  }

  if (/add\s+\d+|stock|packets?|bags?|units?/i.test(lower) && !/invoice|bill|paid|customer/i.test(lower)) {
    const qtyMatch = clause.match(/(\d+)\s*(packets?|bags?|boxes?|kg|liters?|units?|stock)?/i);
    const quantity = qtyMatch ? Number(qtyMatch[1]) : null;
    const unit = qtyMatch?.[2] && qtyMatch[2].toLowerCase() !== 'stock' ? qtyMatch[2].toLowerCase() : 'unit';
    const item = extractItem(clause);
    const allNums = [...clause.replace(/03\d{2}[-\s]?\d{7}/g, '').matchAll(/\b(\d+)\b/g)].map((m) => Number(m[1]));
    const priceMatch = clause.match(/(?:at|@|price|rs\.?)\s*([\d,]+)/i);
    let unitPrice = priceMatch ? Number(priceMatch[1].replace(/,/g, '')) : null;
    if (unitPrice === null && allNums.length >= 2) unitPrice = allNums[1];

    if (!quantity || unitPrice === null) {
      return { missing: 'amount', message: lang.labels.missingAmount };
    }
    return { action: { type: 'UPDATE_STOCK', item, quantity, unitPrice, unit } };
  }

  if (/paid|payment|received|sent\s*(?:me|money|rs)|transfer|deposit|\bpay\b/i.test(lower)) {
    const customerName = extractCustomerName(clause);
    const amount = extractCorrectedAmount(clause);
    if (!customerName) return { missing: 'customer', message: lang.labels.missingCustomer };
    if (!amount) return { missing: 'amount', message: lang.labels.missingAmount };
    let method = 'cash';
    if (/jazzcash/i.test(lower)) method = 'jazzcash';
    else if (/easypaisa/i.test(lower)) method = 'easypaisa';
    else if (/bank|transfer/i.test(lower)) method = 'bank';
    return { action: { type: 'RECORD_PAYMENT', customerName, amount, method } };
  }

  if (/invoice|bill|charge|send\s+(?:a\s+)?(?:bill|invoice)/i.test(lower)) {
    const customerName = extractCustomerName(clause);
    const amount = extractCorrectedAmount(clause);
    const item = extractItem(clause);
    if (!customerName) return { missing: 'customer', message: lang.labels.missingCustomer };
    if (!amount) return { missing: 'amount', message: lang.labels.missingAmount };
    return { action: { type: 'CREATE_INVOICE', customerName, amount, item, quantity: 1 } };
  }

  return null;
}

function understandMock(englishText, langCode = 'ur') {
  const lang = getLang(langCode);
  const cleaned = String(englishText || '').trim();

  if (!cleaned || cleaned.length < 3 || /^(\.+|\?+|noise|unclear|mumble)$/i.test(cleaned)) {
    return {
      status: 'low_confidence',
      actions: [],
      clarification: lang.labels.lowConfidence,
      missingField: '',
      confidence: 0.25,
    };
  }

  const clauses = cleaned
    .split(/(?:\?\s+|,\s*and\s+|\s+and\s+)/i)
    .map((c) => c.trim())
    .filter(Boolean);

  const actions = [];
  let missing = null;
  let sawUnsupported = false;

  for (const clause of clauses) {
    const parsed = parseClause(clause, langCode);
    if (!parsed) continue;
    if (parsed.unsupported) sawUnsupported = true;
    else if (parsed.missing) missing = parsed;
    else if (parsed.action) actions.push(parsed.action);
  }

  if (missing && actions.length === 0) {
    return {
      status: 'needs_clarification',
      actions: [],
      clarification: missing.message,
      missingField: missing.missing,
      confidence: 0.72,
    };
  }

  if (actions.length === 0 || (sawUnsupported && actions.length === 0)) {
    return {
      status: 'unsupported',
      actions: [],
      clarification: lang.labels.cannotDo,
      missingField: '',
      confidence: 0.4,
    };
  }

  return {
    status: 'ready',
    actions,
    clarification: missing ? missing.message : '',
    missingField: missing ? missing.missing : '',
    confidence: 0.92,
  };
}

module.exports = { translateToEnglishMock, understandMock, extractCorrectedAmount, replaceSpokenNumbers };
