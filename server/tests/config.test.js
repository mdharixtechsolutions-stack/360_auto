import test from 'node:test';
import assert from 'node:assert/strict';
import { validateConfig } from '../config.js';

const validEnv = {
  DB_HOST: '127.0.0.1',
  DB_PORT: '3306',
  DB_USER: 'root',
  DB_PASSWORD: '',
  DB_NAME: '360auto_test',
  JWT_SECRET: 'test-secret-that-is-at-least-thirty-two-characters',
};

test('startup config accepts an explicitly empty local MySQL password', () => {
  const config = validateConfig(validEnv);
  assert.equal(config.database.password, '');
  assert.equal(config.database.port, 3306);
});

test('startup config reports missing required values without exposing their contents', () => {
  assert.throws(
    () => validateConfig({ ...validEnv, JWT_SECRET: '' }),
    /Missing required environment value\(s\): JWT_SECRET/,
  );
});

test('startup config rejects invalid ports and short JWT secrets', () => {
  assert.throws(() => validateConfig({ ...validEnv, DB_PORT: '3306mysql' }), /Invalid DB_PORT/);
  assert.throws(() => validateConfig({ ...validEnv, JWT_SECRET: 'short' }), /Invalid JWT_SECRET/);
});
