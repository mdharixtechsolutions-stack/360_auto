import { roundMoney, validateSplitAmounts } from '../lib/financeEngine.js';
import { findLedgerByName } from '../repositories/billingRepository.js';

export function resolvePaymentAmounts(paymentMode, amountReceived, cashAmount = 0, bankAmount = 0) {
  const amount = roundMoney(Number(amountReceived));
  const split = validateSplitAmounts(paymentMode, amount, cashAmount, bankAmount);
  if (!split.valid) return { valid: false, error: split.error };
  return {
    valid: true,
    cashAmount: split.cashAmount,
    bankAmount: split.bankAmount,
  };
}

export function settlementAmountMatchesQuote(amountReceived, settlementQuote) {
  const amount = Number(amountReceived);
  const payoff = Number(settlementQuote?.finalSettlementAmount);
  return Number.isFinite(amount)
    && Number.isFinite(payoff)
    && Math.abs(Math.round(roundMoney(amount) * 100) - Math.round(roundMoney(payoff) * 100)) <= 1;
}

export function resolvePortfolioLedger(state, loanType) {
  const expectedName = loanType === 'mortgage' ? 'Mortgage Loan Portfolio' : 'Vehicle Loan Portfolio';
  return findLedgerByName(state, expectedName)?.name || expectedName;
}
