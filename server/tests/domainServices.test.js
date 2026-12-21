import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveLoginBranch, sanitizeUser, issueAuthTokens, refreshAuthSession } from '../services/authService.js';
import { calculateLoanPlan } from '../services/loansService.js';
import { resolveCollectionReplay, allocateCollection } from '../services/collectionsService.js';
import { resolvePaymentAmounts } from '../services/billingService.js';
import { calculateSeizureSettlement } from '../services/seizureService.js';

test('auth service sanitizes credentials and selects only active branches', () => {
  const user = { id: 'u1', roleSlug: 'admin', passwordHash: 'secret' };
  assert.deepEqual(sanitizeUser(user), { id: 'u1', roleSlug: 'admin' });
  const state = { branches: [{ id: 'inactive', status: 'inactive' }, { id: 'active', status: 'active' }] };
  assert.equal(resolveLoginBranch(state, 'inactive', null).error, 'Selected branch is invalid or inactive.');
  assert.equal(resolveLoginBranch(state, null, 'active').branch.id, 'active');
});

test('auth refresh rotates signed refresh tokens and rejects locked or missing users', () => {
  const state = {
    users: [{ id: 'u1', roleSlug: 'admin', branchId: 'b1' }],
    branches: [{ id: 'b1', status: 'active' }],
  };
  const tokens = issueAuthTokens(state.users[0], state.branches[0]);
  const refreshed = refreshAuthSession(tokens.refreshToken, state);
  assert.ok(refreshed.token);
  assert.notEqual(refreshed.refreshToken, tokens.refreshToken);
  assert.equal(refreshAuthSession(tokens.token, state), null);
  assert.equal(refreshAuthSession(tokens.refreshToken, { ...state, users: [] }), null);
});

test('loan service validates positive principal before schedule calculation', () => {
  assert.throws(() => calculateLoanPlan({ principal: 0 }), /positive number/);
  const plan = calculateLoanPlan({
    principal: 10000,
    annualRate: 12,
    tenure: 2,
    frequency: 'monthly',
    interestType: 'flat',
  });
  assert.equal(plan.schedule.length, 2);
});

test('collection service preserves replay ordering and allocation math', () => {
  const duplicate = { id: 'r1', loanId: 'l1', client_uuid: 'uuid-1' };
  const state = {
    receipts: [duplicate],
    loans: [{ id: 'l1' }],
    syncConflicts: [{ clientUuid: 'uuid-1' }],
  };
  assert.deepEqual(resolveCollectionReplay(state, 'uuid-1'), {
    kind: 'receipt',
    receipt: duplicate,
    loan: state.loans[0],
  });
  const allocation = allocateCollection({
    amountReceived: 1200,
    bounceDue: 100,
    penaltyDue: 100,
    interestDue: 500,
    principalDue: 500,
  });
  assert.equal(allocation.totalAllocated, 1200);
  assert.equal(allocation.bounceSplit, 100);
});

test('billing service resolves split amounts and rejects mismatch', () => {
  assert.deepEqual(resolvePaymentAmounts('split', 150, 50, 100), {
    valid: true,
    cashAmount: 50,
    bankAmount: 100,
  });
  assert.equal(resolvePaymentAmounts('split', 150, 50, 90).valid, false);
  assert.deepEqual(resolvePaymentAmounts('cash', 75), {
    valid: true,
    cashAmount: 75,
    bankAmount: 0,
  });
});

test('seizure service returns an auditable settlement result', () => {
  const settlement = calculateSeizureSettlement({
    totalLoanDue: 10000,
    daysInYard: 2,
    dailyYardRent: 100,
    towingCharges: 250,
    legalCharges: 150,
    auctionSaleAmount: 9000,
  });
  assert.equal(settlement.yardRentTotal, 200);
  assert.equal(settlement.outcome, 'shortfall');
});
