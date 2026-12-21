import test from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../index.js';

test('public branding endpoint returns only the display name and logo URL', async (t) => {
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  }));

  const address = server.address();
  const response = await fetch(`http://127.0.0.1:${address.port}/api/public/branding`);
  assert.equal(response.status, 200);
  const branding = await response.json();
  assert.equal(typeof branding.name, 'string');
  assert.equal(typeof branding.logoUrl, 'string');
  assert.deepEqual(Object.keys(branding).sort(), ['logoUrl', 'name']);
});

test('company logo upload endpoint requires authenticated settings access', async (t) => {
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  }));

  const address = server.address();
  const response = await fetch(`http://127.0.0.1:${address.port}/api/settings/company/logo`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ dataUrl: 'data:image/png;base64,invalid' }),
  });
  assert.equal(response.status, 401);
});
