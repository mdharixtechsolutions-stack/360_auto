import test from 'node:test';
import assert from 'node:assert/strict';
import { withConnectionTransaction } from '../db/pool.js';

function transactionConnection() {
  const calls = [];
  return {
    calls,
    async beginTransaction() { calls.push('begin'); },
    async commit() { calls.push('commit'); },
    async rollback() { calls.push('rollback'); },
  };
}

test('transaction helper commits successful work and returns its result', async () => {
  const connection = transactionConnection();
  const result = await withConnectionTransaction(connection, async () => 'saved');
  assert.equal(result, 'saved');
  assert.deepEqual(connection.calls, ['begin', 'commit']);
});

test('transaction helper rolls back failed work and preserves the original error', async () => {
  const connection = transactionConnection();
  await assert.rejects(
    withConnectionTransaction(connection, async () => { throw new Error('forced failure'); }),
    /forced failure/,
  );
  assert.deepEqual(connection.calls, ['begin', 'rollback']);
});

test('transaction helper preserves a failure if rollback itself fails', async () => {
  const connection = transactionConnection();
  connection.rollback = async () => { throw new Error('rollback failure'); };
  await assert.rejects(
    withConnectionTransaction(connection, async () => { throw new Error('work failure'); }),
    (error) => error.message === 'work failure' && error.rollbackError.message === 'rollback failure',
  );
});
