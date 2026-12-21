import test from 'node:test';
import assert from 'node:assert/strict';
import { authorize, requireRoles } from '../middleware/rbac.js';

function createResponse() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test('authorize rejects missing user and missing permission', () => {
  const response = createResponse();
  authorize('billing', 'create')({}, response, () => assert.fail('must not allow an unauthenticated request'));
  assert.equal(response.statusCode, 401);

  const denied = createResponse();
  authorize('billing', 'create')({ user: { roleSlug: 'staff', permissions: { billing: { view: true } } } }, denied, () => {
    assert.fail('must not allow a missing create permission');
  });
  assert.equal(denied.statusCode, 403);
});

test('authorize and role guard permit explicitly authorized users', () => {
  const user = { roleSlug: 'staff', permissions: { billing: { create: true } } };
  let allowed = false;
  authorize('billing', 'create')({ user }, createResponse(), () => { allowed = true; });
  assert.equal(allowed, true);

  allowed = false;
  requireRoles('staff')({ user }, createResponse(), () => { allowed = true; });
  assert.equal(allowed, true);
});
