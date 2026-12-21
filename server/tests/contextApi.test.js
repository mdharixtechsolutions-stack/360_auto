import test from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../index.js';
import { getDb } from '../db/store.js';
import { issueAuthTokens } from '../services/authService.js';
import { verifyJwt } from '../lib/cryptoAuth.js';

test('context API enforces assigned branches and explicit unaccounted permission', async () => {
  const db = getDb();
  const admin = db.users.find((user) => user.roleSlug === 'superadmin');
  const manager = db.users.find((user) => user.roleSlug === 'manager');
  const branch1 = db.branches.find((branch) => branch.id === 'BR-1');
  const branch2 = db.branches.find((branch) => branch.id === 'BR-2');
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/auth/context`;

  async function switchContext(user, branch, request) {
    const { token } = issueAuthTokens(user, branch, true);
    return fetch(baseUrl, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });
  }

  try {
    const allowed = await switchContext(admin, branch1, { branchId: branch2.id, bookType: 'accounted' });
    assert.equal(allowed.status, 200);
    const session = await allowed.json();
    assert.equal(verifyJwt(session.token).branchId, branch2.id);
    assert.equal(verifyJwt(session.token).bookType, 'accounted');

    const deniedBranch = await switchContext(manager, branch2, { branchId: branch1.id, bookType: 'accounted' });
    assert.equal(deniedBranch.status, 403);

    const deniedBook = await switchContext(admin, branch1, { branchId: branch1.id, bookType: 'unaccounted' });
    assert.equal(deniedBook.status, 403);

    const previousPermissions = admin.customPermissions;
    admin.customPermissions = { accountingBooks: { unaccounted: true } };
    const allowedBook = await switchContext(admin, branch1, { branchId: branch1.id, bookType: 'unaccounted' });
    assert.equal(allowedBook.status, 200);
    assert.equal(verifyJwt((await allowedBook.json()).token).bookType, 'unaccounted');
    admin.customPermissions = previousPermissions;
  } finally {
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }
});
