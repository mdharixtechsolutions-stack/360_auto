import test from 'node:test';
import assert from 'node:assert/strict';
import { api, setAuthToken } from './api.js';

test('API client refreshes a 401 session once and retries with the new token', async (t) => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (path, options) => {
    calls.push({ path, authorization: options.headers.Authorization });
    if (path === '/api/auth/refresh') {
      return new Response(JSON.stringify({ token: 'fresh-token', refreshToken: 'rotated-refresh' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (calls.length === 1) {
      return new Response(JSON.stringify({ error: 'expired' }), {
        status: 401,
        headers: { 'content-type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  setAuthToken('expired-token', 'initial-refresh');
  t.after(() => {
    globalThis.fetch = originalFetch;
    setAuthToken(null);
  });

  const response = await api.get('/state');
  assert.deepEqual(response, { ok: true });
  assert.equal(calls.length, 3);
  assert.equal(calls[0].authorization, 'Bearer expired-token');
  assert.equal(calls[1].path, '/api/auth/refresh');
  assert.equal(calls[2].authorization, 'Bearer fresh-token');
});
