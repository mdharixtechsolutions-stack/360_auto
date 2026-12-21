import test from 'node:test';
import assert from 'node:assert/strict';
import { queueItemMatchesScope } from './offlineSync.js';

test('offline sync only replays items for the same user, branch, and book', () => {
  const queueItem = { userId: 'u1', branchId: 'b1', bookType: 'unaccounted' };
  assert.equal(queueItemMatchesScope(queueItem, { userId: 'u1', branchId: 'b1', bookType: 'unaccounted' }), true);
  assert.equal(queueItemMatchesScope(queueItem, { userId: 'u1', branchId: 'b2', bookType: 'unaccounted' }), false);
  assert.equal(queueItemMatchesScope(queueItem, { userId: 'u2', branchId: 'b1', bookType: 'unaccounted' }), false);
  assert.equal(queueItemMatchesScope(queueItem, { userId: 'u1', branchId: 'b1', bookType: 'accounted' }), false);
  assert.equal(queueItemMatchesScope({ branchId: 'b1' }, { userId: 'u1', branchId: 'b1' }), false);
});
