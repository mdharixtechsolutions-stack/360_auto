import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveFdMaturityClose } from '../services/fdService.js';
import { resolveSeizurePaymentCorrection } from '../services/seizureService.js';

const fd = {
  fdNo: 'FD/2026/0001',
  status: 'active',
  depositAmount: 50000,
  maturityAmount: 55000,
  maturityDate: '2026-01-01',
};

test('FD maturity close checks date, payout balance, and duplicate closure', () => {
  assert.equal(resolveFdMaturityClose({ ...fd, maturityDate: '2027-01-01' }, { today: '2026-12-01' }).code, 'FD_NOT_MATURED');
  assert.equal(resolveFdMaturityClose(fd, { today: '2026-12-01', payoutAmount: 54000 }).code, 'FD_BALANCE_MISMATCH');
  assert.deepEqual(resolveFdMaturityClose(fd, { today: '2026-12-01' }), {
    ok: true,
    expectedPayout: 55000,
    principalPart: 50000,
    interestPart: 5000,
  });
  assert.equal(resolveFdMaturityClose({ ...fd, status: 'closed' }, { today: '2026-12-01' }).code, 'FD_ALREADY_CLOSED');
});

test('seizure corrections are delta-based and block reducing already-collected recovery charges', () => {
  const seizure = { customerRecoveryCharge: 1500, staffBata: 800 };
  const loan = { bounceChargesDue: 100 };
  const correction = resolveSeizurePaymentCorrection({
    seizure,
    loan,
    type: 'staffBata',
    amount: 1000,
    reason: 'Correct payout entry',
  });
  assert.equal(correction.ok, true);
  assert.equal(correction.adjustmentAmount, 200);
  assert.equal(resolveSeizurePaymentCorrection({
    seizure,
    loan,
    type: 'customerRecoveryCharge',
    amount: 1200,
    reason: 'Correct billing error',
  }).code, 'RECOVERY_CHARGE_ALREADY_COLLECTED');
});
