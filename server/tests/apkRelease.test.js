import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { app } from '../index.js';
import {
  formatApkSize,
  inspectApkDirectory,
  inspectApkFile,
  isSafeHttpsUrl,
  MIN_APK_SIZE_BYTES,
} from '../lib/apkRelease.js';

test('APK inspection rejects files below the minimum size and invalid ZIP magic', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), '360auto-apk-'));
  try {
    const undersizedPath = path.join(directory, 'small.apk');
    fs.writeFileSync(undersizedPath, Buffer.from('PK'));
    const undersized = await inspectApkFile(undersizedPath);
    assert.equal(undersized.status, 'invalid');
    assert.match(undersized.reason, /at least/);

    const wrongMagicPath = path.join(directory, 'text.apk');
    const wrongMagic = Buffer.alloc(MIN_APK_SIZE_BYTES, 0x41);
    fs.writeFileSync(wrongMagicPath, wrongMagic);
    const invalid = await inspectApkFile(wrongMagicPath);
    assert.equal(invalid.status, 'invalid');
    assert.match(invalid.reason, /PK signature/);
    assert.equal(invalid.sha256, null);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('APK inspection reports size and SHA-256 only after PK and minimum-size checks pass', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), '360auto-apk-'));
  try {
    const apkPath = path.join(directory, 'valid.apk');
    const bytes = Buffer.alloc(MIN_APK_SIZE_BYTES, 0x41);
    bytes.write('PK', 0, 'ascii');
    fs.writeFileSync(apkPath, bytes);

    const result = await inspectApkFile(apkPath);
    assert.equal(result.status, 'verified');
    assert.equal(result.valid, true);
    assert.equal(result.sizeBytes, MIN_APK_SIZE_BYTES);
    assert.equal(result.sha256, crypto.createHash('sha256').update(bytes).digest('hex'));
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('APK release URLs require HTTPS', () => {
  assert.equal(isSafeHttpsUrl('https://downloads.example.test/360Auto.apk'), true);
  assert.equal(isSafeHttpsUrl('http://downloads.example.test/360Auto.apk'), false);
  assert.equal(isSafeHttpsUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpsUrl('not a URL'), false);
});

test('APK directory inspection prefers named Admin packages and returns real metadata', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), '360auto-apk-dir-'));
  try {
    const invalidPreferred = path.join(directory, '360Auto-Admin.apk');
    fs.writeFileSync(invalidPreferred, Buffer.from('not an apk'));
    const validPath = path.join(directory, '360Auto-Admin-2.apk');
    const bytes = Buffer.alloc(MIN_APK_SIZE_BYTES, 0x41);
    bytes.write('PK', 0, 'ascii');
    fs.writeFileSync(validPath, bytes);

    const inspected = await inspectApkDirectory(directory);
    assert.equal(inspected.valid, true);
    assert.equal(inspected.fileName, '360Auto-Admin-2.apk');
    assert.equal(inspected.sizeBytes, MIN_APK_SIZE_BYTES);
    assert.equal(formatApkSize(inspected.sizeBytes), '0.95 MB');
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('APK metadata and download routes expose checksum headers and HTTPS fallback', async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), '360auto-apk-api-'));
  const environment = {
    APK_STORAGE_DIR: process.env.APK_STORAGE_DIR,
    APP_APK_FILE_PATH: process.env.APP_APK_FILE_PATH,
    APP_APK_DOWNLOAD_URL: process.env.APP_APK_DOWNLOAD_URL,
  };
  process.env.APK_STORAGE_DIR = directory;
  process.env.APP_APK_FILE_PATH = '';
  process.env.APP_APK_DOWNLOAD_URL = '';
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  t.after(async () => {
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    fs.rmSync(directory, { recursive: true, force: true });
    for (const [key, value] of Object.entries(environment)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const apkBytes = Buffer.alloc(MIN_APK_SIZE_BYTES, 0x42);
  apkBytes.write('PK', 0, 'ascii');
  fs.writeFileSync(path.join(directory, '360Auto-Admin.apk'), apkBytes);
  const expectedHash = crypto.createHash('sha256').update(apkBytes).digest('hex');
  process.env.APP_APK_DOWNLOAD_URL = 'https://downloads.example.test/admin.apk';

  const metadataResponse = await fetch(`${baseUrl}/api/apk-releases/latest`);
  assert.equal(metadataResponse.status, 200);
  assert.match(metadataResponse.headers.get('cache-control'), /no-store/);
  const metadata = await metadataResponse.json();
  assert.deepEqual(
    {
      available: metadata.available,
      fileName: metadata.fileName,
      sizeBytes: metadata.sizeBytes,
      sha256: metadata.sha256,
      sourceType: metadata.sourceType,
    },
    {
      available: true,
      fileName: '360Auto-Admin.apk',
      sizeBytes: MIN_APK_SIZE_BYTES,
      sha256: expectedHash,
      sourceType: 'local',
    },
  );
  assert.equal(metadata.downloadUrl, '/api/apk-releases/latest/download');
  assert.equal(metadata.sizeFormatted, '0.95 MB');

  const downloadResponse = await fetch(`${baseUrl}${metadata.downloadUrl}`, { redirect: 'manual' });
  assert.equal(downloadResponse.status, 200);
  assert.equal(downloadResponse.headers.get('content-type'), 'application/vnd.android.package-archive');
  assert.equal(downloadResponse.headers.get('content-length'), String(MIN_APK_SIZE_BYTES));
  assert.match(downloadResponse.headers.get('content-disposition'), /360Auto-Admin\.apk/);
  assert.equal(downloadResponse.headers.get('x-apk-sha256'), expectedHash);
  assert.deepEqual(Buffer.from(await downloadResponse.arrayBuffer()), apkBytes);

  fs.unlinkSync(path.join(directory, '360Auto-Admin.apk'));
  const fallbackMetadataResponse = await fetch(`${baseUrl}/api/apk-releases/latest`);
  const fallbackMetadata = await fallbackMetadataResponse.json();
  assert.equal(fallbackMetadata.available, true);
  assert.equal(fallbackMetadata.sourceType, 'https');
  assert.equal(fallbackMetadata.sha256, null);
  assert.equal(fallbackMetadata.sizeBytes, null);

  const redirectResponse = await fetch(`${baseUrl}${fallbackMetadata.downloadUrl}`, { redirect: 'manual' });
  assert.equal(redirectResponse.status, 302);
  assert.equal(redirectResponse.headers.get('location'), 'https://downloads.example.test/admin.apk');

  process.env.APP_APK_DOWNLOAD_URL = '';
  const unavailableResponse = await fetch(`${baseUrl}/api/apk-releases/latest/download`);
  assert.equal(unavailableResponse.status, 404);
  assert.match(unavailableResponse.headers.get('cache-control'), /no-store/);
  assert.equal((await unavailableResponse.json()).code, 'APK_NOT_READY');

  fs.writeFileSync(path.join(directory, 'stub.apk'), Buffer.from('not an APK'));
  const invalidResponse = await fetch(`${baseUrl}/api/apk-releases/latest/download`);
  assert.equal(invalidResponse.status, 422);
  assert.equal((await invalidResponse.json()).code, 'APK_NOT_READY');
});
