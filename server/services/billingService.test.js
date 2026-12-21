import test from 'node:test';
import assert from 'node:assert/strict';
import { settlementAmountMatchesQuote } from './billingService.js';

test('settlement validation accepts the quoted amount and rejects under- or over-payment', () => {
  const quote = { finalSettlementAmount: 12500.5 };
  assert.equal(settlementAmountMatchesQuote(12500.5, quote), true);
  assert.equal(settlementAmountMatchesQuote(12500.49, quote), true);
  assert.equal(settlementAmountMatchesQuote(12500.48, quote), false);
  assert.equal(settlementAmountMatchesQuote(13000, quote), false);
  assert.equal(settlementAmountMatchesQuote(Number.NaN, quote), false);
});
