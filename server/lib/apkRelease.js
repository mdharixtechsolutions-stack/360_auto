import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const MIN_APK_SIZE_BYTES = 1_000_000;

export function isSafeHttpsUrl(urlString) {
  if (typeof urlString !== 'string' || !urlString.trim()) return false;
  try {
    const url = new URL(urlString.trim());
    return url.protocol === 'https:' && Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

export async function inspectApkFile(filePath) {
  let stat;
  try {
    stat = await fs.promises.stat(filePath);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
      return {
        filePath,
        filePresent: false,
        valid: false,
        status: 'missing',
        reason: 'APK file is not present.',
        sizeBytes: 0,
        sha256: null,
      };
    }
    throw error;
  }

  if (!stat.isFile()) {
    return {
      filePath,
      fileName: path.basename(filePath),
      filePresent: true,
      valid: false,
      status: 'invalid',
      reason: 'APK path is not a regular file.',
      sizeBytes: stat.size,
      sha256: null,
    };
  }

  if (stat.size < MIN_APK_SIZE_BYTES) {
    return {
      filePath,
      filePresent: true,
      valid: false,
      status: 'invalid',
      reason: `APK file must be at least ${MIN_APK_SIZE_BYTES} bytes.`,
      sizeBytes: stat.size,
      sha256: null,
    };
  }

  const fileHandle = await fs.promises.open(filePath, 'r');
  let header;
  try {
    header = Buffer.alloc(2);
    const { bytesRead } = await fileHandle.read(header, 0, header.length, 0);
    if (bytesRead !== 2 || header[0] !== 0x50 || header[1] !== 0x4b) {
      return {
        filePath,
        filePresent: true,
        valid: false,
        status: 'invalid',
        reason: 'APK file does not begin with the ZIP/APK PK signature.',
        sizeBytes: stat.size,
        sha256: null,
      };
    }
  } finally {
    await fileHandle.close();
  }

  const sha256 = await new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.once('error', reject);
    stream.once('end', () => resolve(hash.digest('hex')));
  });

  return {
    filePath,
    filePresent: true,
    valid: true,
    status: 'verified',
    reason: '',
    sizeBytes: stat.size,
    sha256,
  };
}

export async function inspectApkDirectory(directoryPath, preferredFilePath = '') {
  let directoryEntries = [];
  try {
    directoryEntries = await fs.promises.readdir(directoryPath, { withFileTypes: true });
  } catch (error) {
    if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
  }

  const apkEntries = await Promise.all(
    directoryEntries
      .filter((entry) => entry.isFile() && path.extname(entry.name).toLowerCase() === '.apk')
      .map(async (entry) => {
        const filePath = path.join(directoryPath, entry.name);
        try {
          const stat = await fs.promises.stat(filePath);
          return stat.isFile() ? { filePath, fileName: entry.name, modifiedAt: stat.mtimeMs } : null;
        } catch (error) {
          if (error.code === 'ENOENT') return null;
          throw error;
        }
      }),
  );
  const preferred = preferredFilePath ? path.resolve(preferredFilePath) : '';
  const candidates = [
    ...(preferred ? [{ filePath: preferred, fileName: path.basename(preferred), modifiedAt: Number.POSITIVE_INFINITY, isPreferred: true }] : []),
    ...apkEntries.filter(Boolean).map((entry) => ({ ...entry, isPreferred: false })),
  ];
  const seenPaths = new Set();
  const uniqueCandidates = candidates.filter((candidate) => {
    const key = path.resolve(candidate.filePath).toLowerCase();
    if (seenPaths.has(key)) return false;
    seenPaths.add(key);
    return true;
  });
  const priority = (fileName) => {
    const name = fileName.toLowerCase();
    if (name === '360auto-admin.apk') return 0;
    if (name === '360auto.apk') return 1;
    return 2;
  };
  uniqueCandidates.sort((left, right) => (
    Number(right.isPreferred) - Number(left.isPreferred)
    || priority(left.fileName) - priority(right.fileName)
    || right.modifiedAt - left.modifiedAt
    || left.fileName.localeCompare(right.fileName)
  ));

  let firstInvalid = null;
  for (const candidate of uniqueCandidates) {
    const inspected = await inspectApkFile(candidate.filePath);
    if (inspected.valid) return { ...inspected, fileName: candidate.fileName };
    if (inspected.filePresent && !firstInvalid) {
      firstInvalid = { ...inspected, fileName: candidate.fileName };
    }
  }
  if (firstInvalid) return firstInvalid;
  const missingPath = preferred || path.join(directoryPath, '360Auto-Admin.apk');
  return { ...(await inspectApkFile(missingPath)), fileName: path.basename(missingPath) };
}

export function formatApkSize(sizeBytes) {
  if (!Number.isFinite(Number(sizeBytes)) || Number(sizeBytes) < 0) return null;
  return `${(Number(sizeBytes) / (1024 * 1024)).toFixed(2)} MB`;
}
