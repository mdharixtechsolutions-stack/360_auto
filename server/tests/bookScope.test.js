import test from 'node:test';
import assert from 'node:assert/strict';
import {
  allowedBranchesForUser,
  filterApiPayload,
  filterStateForScope,
  hasUnaccountedPermission,
  normalizeBusinessState,
  requestTargetsInScope,
} from '../lib/bookScope.js';
import { runWithRequestScope } from '../lib/requestScope.js';
import { resolveCollectionReplay } from '../services/collectionsService.js';

test('filters business records and API payloads by branch and accounting book', () => {
  const state = {
    branches: [{ id: 'b1' }, { id: 'b2' }],
    customers: [
      { id: 'c1', branchId: 'b1', bookType: 'accounted' },
      { id: 'c2', branchId: 'b2', bookType: 'unaccounted' },
      { id: 'c3', branchId: 'b2', bookType: 'accounted' },
    ],
    loans: [{ id: 'l2', branchId: 'b2', bookType: 'unaccounted' }],
  };
  const scope = { branchId: 'b2', bookType: 'unaccounted' };
  const ids = new Map([
    ['customers', new Set(['c2'])],
    ['loans', new Set(['l2'])],
  ]);
  const filtered = filterStateForScope(state, scope, ids);
  assert.deepEqual(filtered.customers.map((item) => item.id), ['c2']);
  assert.deepEqual(filtered.loans.map((item) => item.id), ['l2']);
  assert.deepEqual(filterApiPayload(state.customers, scope).map((item) => item.id), ['c2']);
});

test('legacy records normalize to accounted scope and ledgers are copied per branch/book', () => {
  const state = {
    branches: [{ id: 'b1' }, { id: 'b2' }],
    customers: [{ id: 'c1', branchId: 'b1' }],
    loans: [],
    vouchers: [],
    ledgers: [{ id: 'cash', name: 'Cash', group: 'Asset', balance: 500 }],
  };
  assert.equal(normalizeBusinessState(state, { branchId: 'b1', bookType: 'accounted' }), true);
  assert.equal(state.customers[0].bookType, 'accounted');
  assert.equal(state.ledgers.length, 4);
  assert.ok(state.ledgers.some((ledger) => ledger.branchId === 'b2' && ledger.bookType === 'unaccounted'));
  assert.equal(state.ledgers.find((ledger) => ledger.branchId === 'b2' && ledger.bookType === 'accounted').balance, 0);
});

test('admins require explicit unaccounted permission and regular users get assigned branches only', () => {
  assert.equal(hasUnaccountedPermission({ roleSlug: 'superadmin' }), false);
  assert.equal(hasUnaccountedPermission({
    roleSlug: 'superadmin',
    customPermissions: { accountingBooks: { unaccounted: true } },
  }), true);
  const state = { branches: [{ id: 'b1' }, { id: 'b2' }] };
  assert.deepEqual(
    allowedBranchesForUser(state, { roleSlug: 'manager', branchId: 'b1' }).map((item) => item.id),
    ['b1'],
  );
  assert.deepEqual(
    allowedBranchesForUser(state, { roleSlug: 'superadmin' }).map((item) => item.id),
    ['b1', 'b2'],
  );
});

test('rejects cross-scope record references and idempotency replays', () => {
  const state = {
    customers: [{ id: 'c2', branchId: 'b2', bookType: 'unaccounted' }],
    loans: [{ id: 'l2', branchId: 'b2', bookType: 'unaccounted' }],
    receipts: [{ id: 'r2', loanId: 'l2', clientUuid: 'same-key', branchId: 'b2', bookType: 'unaccounted' }],
    syncConflicts: [],
    backdatedApprovals: [],
  };
  const scope = { branchId: 'b1', bookType: 'accounted' };
  assert.equal(requestTargetsInScope({ body: { loanId: 'l2' }, params: {} }, state, scope), false);
  assert.equal(runWithRequestScope(scope, () => resolveCollectionReplay(state, 'same-key')), null);
});
