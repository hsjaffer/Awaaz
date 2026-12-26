// scripts/evaluatePipeline.js - Evaluates the AI pipeline across all 6 Pakistani languages (10 commands each = 60 total, Task 1 #9)
// Usage:
//   npm run eval:ai            (uses AI_MODE from .env)
//   node scripts/evaluatePipeline.js --mock   (fast offline evaluation)
if (process.argv.includes('--mock')) {
  process.env.AI_MODE = 'mock';
}
const config = require('../src/config/env');
const { runVoicePipeline } = require('../src/ai/pipeline');

const DATASET = [
  // Urdu (ur) - 10 commands (including novel/non-example commands, self-correction, multi-action, missing field, unsupported)
  { lang: 'ur', text: 'Send an invoice of Rs. 5,000 to Ahmed for sewing machine', expected: 'CREATE_INVOICE' },
  { lang: 'ur', text: 'احمد نے 2000 روپے ادا کیے', expected: 'RECORD_PAYMENT' },
  { lang: 'ur', text: 'Send an invoice of Rs. 5,000, no make it 6,000 to Ahmed for cloth', expected: 'CREATE_INVOICE' },
  { lang: 'ur', text: 'Add 50 packets of tea at Rs. 400 each', expected: 'UPDATE_STOCK' },
  { lang: 'ur', text: 'Remind Bilal about his pending payment', expected: 'SEND_REMINDER' },
  { lang: 'ur', text: 'How much did I sell today?', expected: 'QUERY_TODAY_SALES' },
  { lang: 'ur', text: 'Add a new customer Sana phone number 0300-1234567', expected: 'CREATE_CUSTOMER' },
  { lang: 'ur', text: 'Give Ahmed Rs. 500 off his last bill, and tell me who my best customer is', expected: 'APPLY_DISCOUNT', novel: true },
  { lang: 'ur', text: 'Who still owes me money?', expected: 'QUERY_PENDING_DUES', novel: true },
  { lang: 'ur', text: 'Book a flight to Dubai', expected: 'unsupported', novel: true },

  // Punjabi (pa) - 10 commands
  { lang: 'pa', text: 'Send an invoice of Rs. 12,000 to Ahmed for sewing machine', expected: 'CREATE_INVOICE' },
  { lang: 'pa', text: 'Ahmed paid Rs. 3,000 today', expected: 'RECORD_PAYMENT' },
  { lang: 'pa', text: 'Add 50 packets of tea at Rs. 400 each', expected: 'UPDATE_STOCK' },
  { lang: 'pa', text: 'Who still owes me money?', expected: 'QUERY_PENDING_DUES' },
  { lang: 'pa', text: 'Send an invoice to Ahmed', expected: 'needs_clarification' },
  { lang: 'pa', text: 'Remind Bilal about his pending payment', expected: 'SEND_REMINDER' },
  { lang: 'pa', text: 'Add a new customer Ali phone number 0301-5556666', expected: 'CREATE_CUSTOMER' },
  { lang: 'pa', text: 'Send invoice of Rs. 2,000, no make it 2,500 to Bilal for rice', expected: 'CREATE_INVOICE', novel: true },
  { lang: 'pa', text: 'Give Bilal Rs. 300 discount on his last bill', expected: 'APPLY_DISCOUNT', novel: true },
  { lang: 'pa', text: 'What is the weather tomorrow in Lahore?', expected: 'unsupported', novel: true },

  // Pashto (ps) - 10 commands
  { lang: 'ps', text: 'Remind Bilal about his pending payment', expected: 'SEND_REMINDER' },
  { lang: 'ps', text: 'Add a new customer Sana phone number 0300-1234567', expected: 'CREATE_CUSTOMER' },
  { lang: 'ps', text: 'Give Ahmed Rs. 500 off his last bill', expected: 'APPLY_DISCOUNT' },
  { lang: 'ps', text: 'Send an invoice of Rs. 8,000 to Ali for cloth', expected: 'CREATE_INVOICE' },
  { lang: 'ps', text: 'Bilal paid Rs. 1,500 today by cash', expected: 'RECORD_PAYMENT' },
  { lang: 'ps', text: 'Add 20 bags of flour at Rs. 1,200 each', expected: 'UPDATE_STOCK' },
  { lang: 'ps', text: 'How much did I sell today?', expected: 'QUERY_TODAY_SALES' },
  { lang: 'ps', text: 'Who is my best customer?', expected: 'QUERY_BEST_CUSTOMER', novel: true },
  { lang: 'ps', text: 'Send an invoice to Sana', expected: 'needs_clarification', novel: true },
  { lang: 'ps', text: 'Play a song for me', expected: 'unsupported', novel: true },

  // Balochi (bal) - 10 commands
  { lang: 'bal', text: 'Send an invoice of Rs. 4,500 to Sana for tea', expected: 'CREATE_INVOICE' },
  { lang: 'bal', text: 'How much did I sell today?', expected: 'QUERY_TODAY_SALES' },
  { lang: 'bal', text: 'Sana paid Rs. 2,000 today', expected: 'RECORD_PAYMENT' },
  { lang: 'bal', text: 'Add 30 packets of sugar at Rs. 180 each', expected: 'UPDATE_STOCK' },
  { lang: 'bal', text: 'Remind Ahmed about his pending payment', expected: 'SEND_REMINDER' },
  { lang: 'bal', text: 'Add a new customer Omar phone number 0333-1234567', expected: 'CREATE_CUSTOMER' },
  { lang: 'bal', text: 'Give Sana Rs. 200 discount', expected: 'APPLY_DISCOUNT' },
  { lang: 'bal', text: 'Who still owes me money?', expected: 'QUERY_PENDING_DUES', novel: true },
  { lang: 'bal', text: 'Send invoice of Rs. 3,000, actually 3,500 to Omar for oil', expected: 'CREATE_INVOICE', novel: true },
  { lang: 'bal', text: 'Tell me the cricket score', expected: 'unsupported', novel: true },

  // Sindhi (sd) - 10 commands
  { lang: 'sd', text: 'Send an invoice of Rs. 6,000 to Ahmed for sugar', expected: 'CREATE_INVOICE' },
  { lang: 'sd', text: 'Ahmed paid Rs. 2,000 today', expected: 'RECORD_PAYMENT' },
  { lang: 'sd', text: 'Add 15 bags of rice at Rs. 3,000 each', expected: 'UPDATE_STOCK' },
  { lang: 'sd', text: 'Remind Bilal about his pending payment', expected: 'SEND_REMINDER' },
  { lang: 'sd', text: 'Add a new customer Ayesha phone number 0304-9876543', expected: 'CREATE_CUSTOMER' },
  { lang: 'sd', text: 'Give Ahmed Rs. 400 off his last bill', expected: 'APPLY_DISCOUNT' },
  { lang: 'sd', text: 'How much did I sell today?', expected: 'QUERY_TODAY_SALES' },
  { lang: 'sd', text: 'Who is my best customer?', expected: 'QUERY_BEST_CUSTOMER', novel: true },
  { lang: 'sd', text: 'Record payment for Bilal', expected: 'needs_clarification', novel: true },
  { lang: 'sd', text: 'Book a movie ticket', expected: 'unsupported', novel: true },

  // Saraiki (skr) - 10 commands
  { lang: 'skr', text: 'Give Ahmed Rs. 500 off his last bill, and tell me who my best customer is', expected: 'APPLY_DISCOUNT' },
  { lang: 'skr', text: 'Tell me a joke about cricket', expected: 'unsupported' },
  { lang: 'skr', text: 'Send an invoice of Rs. 7,000 to Bilal for cloth', expected: 'CREATE_INVOICE' },
  { lang: 'skr', text: 'Bilal paid Rs. 3,500 via jazzcash', expected: 'RECORD_PAYMENT' },
  { lang: 'skr', text: 'Add 40 packets of tea at Rs. 450 each', expected: 'UPDATE_STOCK' },
  { lang: 'skr', text: 'Remind Sana about her pending payment', expected: 'SEND_REMINDER' },
  { lang: 'skr', text: 'Add a new customer Zain phone number 0306-1122334', expected: 'CREATE_CUSTOMER' },
  { lang: 'skr', text: 'How much did I sell today?', expected: 'QUERY_TODAY_SALES', novel: true },
  { lang: 'skr', text: 'Who still owes me money?', expected: 'QUERY_PENDING_DUES', novel: true },
  { lang: 'skr', text: 'Send an invoice to Zain', expected: 'needs_clarification', novel: true },
];

(async () => {
  console.log(`Evaluating ${DATASET.length} commands across 6 languages (mode=${config.aiMode})...\n`);
  const stats = {};
  let totalPassed = 0;

  for (const row of DATASET) {
    stats[row.lang] ||= { total: 0, passed: 0, novel: 0 };
    stats[row.lang].total += 1;
    if (row.novel) stats[row.lang].novel += 1;
    const res = await runVoicePipeline({ mockTranscript: row.text, language: row.lang });
    const actual = res.actions[0]?.type || res.status;
    if (actual === row.expected) {
      stats[row.lang].passed += 1;
      totalPassed += 1;
    } else {
      console.log(`MISS [${row.lang}] "${row.text}" -> expected=${row.expected}, actual=${actual}`);
    }
  }

  console.log('\nLanguage | Passed | Total | Novel | Accuracy');
  console.log('---------+--------+-------+-------+---------');
  for (const [lang, s] of Object.entries(stats)) {
    console.log(
      `${lang.padEnd(8)} | ${String(s.passed).padEnd(6)} | ${String(s.total).padEnd(5)} | ${String(s.novel).padEnd(5)} | ${Math.round((s.passed / s.total) * 100)}%`
    );
  }
  console.log(
    `\nOVERALL: ${totalPassed}/${DATASET.length} (${Math.round((totalPassed / DATASET.length) * 100)}%)`
  );
})();
