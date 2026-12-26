// tests/unit.test.js - Unit tests for intent schema, self-correction, multi-action & tenant plugin (Task 5)
const { validateActions } = require('../src/ai/actionCatalogue');
const { understandMock, extractCorrectedAmount } = require('../src/ai/mockParser');
const { currentTenant, runWithTenant } = require('../src/tenancy/context');
const { maskPhone } = require('../src/utils/logger');

describe('AI Action Catalogue Validation', () => {
  test('accepts valid CREATE_INVOICE action', () => {
    const res = validateActions({
      status: 'ready',
      actions: [{ type: 'CREATE_INVOICE', customerName: 'Ahmed', amount: 5000, item: 'tea', quantity: 1 }],
    });
    expect(res.success).toBe(true);
  });

  test('rejects unknown action hallucinated by LLM', () => {
    const res = validateActions({
      status: 'ready',
      actions: [{ type: 'DELETE_ALL_DATA' }],
    });
    expect(res.success).toBe(false);
  });

  test('rejects negative invoice amount', () => {
    const res = validateActions({
      status: 'ready',
      actions: [{ type: 'CREATE_INVOICE', customerName: 'Ahmed', amount: -500 }],
    });
    expect(res.success).toBe(false);
  });

  test('rejects 7-digit phone number for CREATE_CUSTOMER and accepts 11-digit Pakistani number', () => {
    const bad = validateActions({
      status: 'ready',
      actions: [{ type: 'CREATE_CUSTOMER', name: 'Hiba', phone: '1234567' }],
    });
    expect(bad.success).toBe(false);

    const good = validateActions({
      status: 'ready',
      actions: [{ type: 'CREATE_CUSTOMER', name: 'Hiba', phone: '0300-1234567' }],
    });
    expect(good.success).toBe(true);
    expect(good.data.actions[0].phone).toBe('03001234567');
  });
});

describe('Open-ended speech parser', () => {
  test('handles self-correction ("5,000, no make it 6,000")', () => {
    expect(extractCorrectedAmount('Send invoice of Rs. 5,000, no make it 6,000 to Ahmed')).toBe(6000);
    const parsed = understandMock('Send invoice of Rs. 5,000, no make it 6,000 to Ahmed for cloth', 'ur');
    expect(parsed.actions[0].type).toBe('CREATE_INVOICE');
    expect(parsed.actions[0].amount).toBe(6000);
  });

  test('handles multiple actions in one sentence', () => {
    const parsed = understandMock('Give Mr. Ahmed Rs. 500 off his last bill, and tell me who my best customer is this month', 'ur');
    expect(parsed.status).toBe('ready');
    expect(parsed.actions.map((a) => a.type)).toEqual(['APPLY_DISCOUNT', 'QUERY_BEST_CUSTOMER']);
  });

  test('asks for missing amount instead of guessing', () => {
    const parsed = understandMock('Send an invoice to Ahmed', 'ur');
    expect(parsed.status).toBe('needs_clarification');
    expect(parsed.missingField).toBe('amount');
  });

  test('marks unrelated request as unsupported honestly', () => {
    const parsed = understandMock('Book a flight ticket to Dubai', 'ur');
    expect(parsed.status).toBe('unsupported');
    expect(parsed.actions).toHaveLength(0);
  });

  test('handles noisy/empty input as low_confidence', () => {
    const parsed = understandMock('...', 'ur');
    expect(parsed.status).toBe('low_confidence');
  });

  test('understands spoken Urdu number words (پانچ ہزار)', () => {
    const { translateToEnglishMock } = require('../src/ai/mockParser');
    const en = translateToEnglishMock('احمد کو پانچ ہزار روپے کا بل بھیجو');
    const parsed = understandMock(en, 'ur');
    expect(parsed.status).toBe('ready');
    expect(parsed.actions[0].type).toBe('CREATE_INVOICE');
    expect(parsed.actions[0].amount).toBe(5000);
    expect(parsed.actions[0].customerName).toBe('Ahmed');
  });

  test('understands Roman Urdu commands', () => {
    const { translateToEnglishMock } = require('../src/ai/mockParser');
    const en = translateToEnglishMock('Ahmed ko 5000 ka bill bhejo');
    const parsed = understandMock(en, 'rur');
    expect(parsed.status).toBe('ready');
    expect(parsed.actions[0].type).toBe('CREATE_INVOICE');
    expect(parsed.actions[0].amount).toBe(5000);
  });

  test('understands Roman Urdu sales query', () => {
    const { translateToEnglishMock } = require('../src/ai/mockParser');
    const en = translateToEnglishMock('Aaj kitni sale hui?');
    const parsed = understandMock(en, 'rur');
    expect(parsed.status).toBe('ready');
    expect(parsed.actions[0].type).toBe('QUERY_TODAY_SALES');
  });
});

describe('Tenant isolation & privacy helpers', () => {
  test('currentTenant() fails closed outside request context', () => {
    expect(() => currentTenant()).toThrow(/No tenant context/);
  });

  test('runWithTenant() exposes tenantId inside AsyncLocalStorage', () => {
    const result = runWithTenant('tenant-123', () => currentTenant());
    expect(result).toBe('tenant-123');
  });

  test('maskPhone() hides personal digits', () => {
    expect(maskPhone('03001234567')).toBe('*******4567');
  });
});
