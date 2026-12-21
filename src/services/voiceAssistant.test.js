import test from 'node:test';
import assert from 'node:assert/strict';
import { answerFinanceQuery, normalizeTanglishTranscript, parseFinanceCommand } from './voiceAssistant.js';

test('parses receipt commands without mistaking a mobile number for the amount', () => {
  assert.deepEqual(parseFinanceCommand('collect ₹1,500 cash from 9876543210'), {
    intent: 'receipt',
    amount: 1500,
    waiverAmount: 0,
    paymentMode: 'cash',
    loanNumber: '',
    phone: '9876543210',
    searchTerm: '9876543210',
  });
});

test('parses loan-number settlement and waiver commands', () => {
  const result = parseFinanceCommand('settle LN-1001 with waiver 500');
  assert.equal(result.intent, 'settlement');
  assert.equal(result.loanNumber, 'LN-1001');
  assert.equal(result.waiverAmount, 500);
  assert.equal(result.amount, null);
  assert.equal(result.searchTerm, 'LN-1001');
});

test('supports a numeric loan number when explicitly labeled', () => {
  const result = parseFinanceCommand('collect 1500 for loan number 12345');
  assert.equal(result.intent, 'receipt');
  assert.equal(result.amount, 1500);
  assert.equal(result.searchTerm, '12345');
});

test('parses Tamil receipt commands and keeps the customer name for matching', () => {
  const result = parseFinanceCommand('வசூல் ₹1,500 குமார்');
  assert.equal(result.intent, 'receipt');
  assert.equal(result.amount, 1500);
  assert.equal(result.searchTerm, 'குமார்');
});

test('recognizes finance queries and navigation commands', () => {
  assert.equal(parseFinanceCommand("What's today's collection?").query, 'today_collection');
  assert.equal(parseFinanceCommand('open reports').view, 'reports-active');
  assert.match(answerFinanceQuery('overdue', {
    loans: [{ status: 'overdue', dpdDays: 12, emiAmount: 1000, odPenaltyDue: 50 }],
  }), /1 loan\(s\).*₹1,050/);
});

test('normalizes Tanglish receipt phrasing and mixed spoken amount scales', () => {
  const result = parseFinanceCommand('Ravi ku one lakh 50 thousand roobai vasool pannunga cash la');
  assert.equal(result.intent, 'receipt');
  assert.equal(result.amount, 150000);
  assert.equal(result.paymentMode, 'cash');
  assert.equal(result.searchTerm, 'ravi');
  assert.equal(normalizeTanglishTranscript('vasool pannunga ௧௫௦௦ roobaayi'), 'collect 1500 rupees');
});

test('parses Tanglish settlement and finance queries', () => {
  const settlement = parseFinanceCommand('LN-1001 loan close pannunga');
  assert.equal(settlement.intent, 'settlement');
  assert.equal(settlement.loanNumber, 'LN-1001');
  assert.equal(parseFinanceCommand('kaiyila cash evlo irukku').query, 'cash');
  assert.equal(parseFinanceCommand('innaiku collection evlo').query, 'today_collection');
  assert.equal(parseFinanceCommand('baaki evlo').query, 'pending_dues');
});

test('parses Tamil word-form amounts with Tamil customer names', () => {
  const result = parseFinanceCommand('குமார் ஒரு லட்சம் ஐம்பது ஆயிரம் ரூபாய் வசூல்');
  assert.equal(result.intent, 'receipt');
  assert.equal(result.amount, 150000);
  assert.equal(result.searchTerm, 'குமார்');
});
