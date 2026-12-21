import { calculateAuctionSettlement, roundMoney } from '../lib/financeEngine.js';
import { findSeizureById } from '../repositories/seizureRepository.js';

export function getSeizure(state, seizureId) {
  return findSeizureById(state, seizureId);
}

export function calculateSeizureSettlement(input) {
  return calculateAuctionSettlement(input);
}

export function resolveSeizurePaymentCorrection({ seizure, loan, type, amount, reason }) {
  if (!['customerRecoveryCharge', 'staffBata'].includes(type)) {
    return { ok: false, status: 400, error: 'Select a customer recovery charge or staff bata correction.' };
  }
  if (!Number.isFinite(Number(amount)) || Number(amount) < 0) {
    return { ok: false, status: 400, error: 'Corrected amount must be a non-negative number.' };
  }
  if (typeof reason !== 'string' || reason.trim().length < 5) {
    return { ok: false, status: 400, error: 'Enter a correction reason of at least five characters.' };
  }
  const previousAmount = roundMoney(Number(seizure[type]) || 0);
  const correctedAmount = roundMoney(Number(amount));
  const adjustmentAmount = roundMoney(correctedAmount - previousAmount);
  if (adjustmentAmount === 0) {
    return { ok: false, status: 409, error: 'The corrected amount matches the current amount; no adjustment is required.' };
  }
  if (
    type === 'customerRecoveryCharge'
    && adjustmentAmount < 0
    && roundMoney(Number(loan.bounceChargesDue) || 0) < Math.abs(adjustmentAmount)
  ) {
    return {
      ok: false,
      status: 409,
      code: 'RECOVERY_CHARGE_ALREADY_COLLECTED',
      error: 'The recovery charge has already been partly or fully collected. Reconcile the collection before reducing this charge.',
    };
  }
  return {
    ok: true,
    type,
    previousAmount,
    correctedAmount,
    adjustmentAmount,
    reason: reason.trim(),
  };
}
