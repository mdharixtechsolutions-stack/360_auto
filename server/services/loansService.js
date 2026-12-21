import { calculateLoanSchedule, calculateTopUpSchedule } from '../lib/financeEngine.js';
import { findLoanById } from '../repositories/loansRepository.js';

export function getLoan(state, loanId) {
  return findLoanById(state, loanId);
}

export function calculateLoanPlan(input) {
  if (!Number.isFinite(Number(input.principal)) || Number(input.principal) <= 0) {
    throw new Error('Loan principal must be a positive number.');
  }
  return calculateLoanSchedule(input);
}

export function calculateTopUpPlan(input) {
  if (!Number.isFinite(Number(input.topUpAmount)) || Number(input.topUpAmount) <= 0) {
    throw new Error('Top-up amount must be a positive number.');
  }
  return calculateTopUpSchedule(input);
}
