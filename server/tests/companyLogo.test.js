import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeCompanyLogoDataUrl } from '../lib/companyLogo.js';

test('company logo decoder accepts supported raster image signatures', () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01]);
  const decoded = decodeCompanyLogoDataUrl(`data:image/png;base64,${png.toString('base64')}`);
  assert.equal(decoded.extension, 'png');
  assert.equal(decoded.mimeType, 'image/png');
  assert.deepEqual(decoded.buffer, png);
});

test('company logo decoder rejects unsupported, mismatched, and oversized uploads', () => {
  assert.throws(() => decodeCompanyLogoDataUrl('data:image/svg+xml;base64,PHN2Zy8+'), /PNG, JPEG, or WebP/);
  assert.throws(() => decodeCompanyLogoDataUrl('data:image/png;base64,/9j/AA=='), /does not match/);

  const oversized = Buffer.alloc(2 * 1024 * 1024 + 1);
  oversized.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.throws(
    () => decodeCompanyLogoDataUrl(`data:image/png;base64,${oversized.toString('base64')}`),
    /no larger than 2 MB/,
  );
});
