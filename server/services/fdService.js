import { roundMoney } from '../lib/financeEngine.js';

export function resolveFdMaturityClose(fd, { payoutAmount, today = new Date().toISOString().slice(0, 10) } = {}) {
  if (fd.status === 'closed' || fd.closedAt) {
    return { ok: false, status: 409, code: 'FD_ALREADY_CLOSED', error: 'This FD has already been closed.' };
  }
  if (!['active', 'matured'].includes(fd.status) || !/^\d{4}-\d{2}-\d{2}$/.test(fd.maturityDate || '') || fd.maturityDate > today) {
    return {
      ok: false,
      status: 409,
      code: 'FD_NOT_MATURED',
      error: `FD maturity date ${fd.maturityDate} has not been reached.`,
    };
  }
  const expectedPayout = roundMoney(Math.max(0, Number(fd.maturityAmount) || 0));
  const requestedPayout = roundMoney(Number(payoutAmount ?? expectedPayout));
  if (expectedPayout <= 0 || Math.abs(requestedPayout - expectedPayout) > 0.01) {
    return {
      ok: false,
      status: 409,
      code: 'FD_BALANCE_MISMATCH',
      error: 'Maturity payout does not match the FD balance. Recheck the maturity value before closing.',
      expectedPayout,
    };
  }
  return {
    ok: true,
    expectedPayout,
    principalPart: roundMoney(Math.max(0, Number(fd.depositAmount) || 0)),
    interestPart: roundMoney(Math.max(0, expectedPayout - (Number(fd.depositAmount) || 0))),
  };
}
