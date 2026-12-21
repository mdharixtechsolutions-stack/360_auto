import test from 'node:test';
import assert from 'node:assert/strict';
import { buildQueryString, filterRecords } from './query.js';

test('query helper serializes arrays and skips empty values', () => {
  assert.equal(buildQueryString({ status: 'active', page: 0, q: '', tags: ['vehicle', 'mortgage'] }), '?status=active&page=0&tags=vehicle&tags=mortgage');
});

test('filter helper applies case-insensitive search and exact field filters', () => {
  const rows = [
    { name: 'Chennai Branch', status: 'active' },
    { name: 'Coimbatore Branch', status: 'inactive' },
  ];
  assert.deepEqual(filterRecords(rows, { search: 'CHENNAI', fields: ['name'] }), [rows[0]]);
  assert.deepEqual(filterRecords(rows, { filters: { status: 'inactive' } }), [rows[1]]);
});
