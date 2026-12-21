import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspectApkFile } from '../server/lib/apkRelease.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIN_SIZE_LABEL = '1,000,000 bytes';

function getTargetPath() {
  if (process.env.APP_APK_FILE_PATH) {
    return path.resolve(ROOT, process.env.APP_APK_FILE_PATH);
  }
  return path.resolve(ROOT, process.env.APK_STORAGE_DIR || path.join('server', 'releases'), '360Auto.apk');
}

async function main() {
  const [inputPath, ...options] = process.argv.slice(2);
  const install = options.includes('--install');
  const replace = options.includes('--replace');
  const unknownOption = options.find((option) => !['--install', '--replace'].includes(option));

  if (!inputPath || unknownOption || (replace && !install)) {
    throw new Error('Usage: npm run verify:apk -- <signed-apk-path> [--install [--replace]]');
  }

  const sourcePath = path.resolve(process.cwd(), inputPath);
  const source = await inspectApkFile(sourcePath);
  if (!source.valid) {
    throw new Error(`APK verification failed: ${source.reason} File: ${sourcePath}`);
  }

  console.log('APK package checks passed (PK ZIP signature and minimum size).');
  console.log(`File: ${sourcePath}`);
  console.log(`Size: ${source.sizeBytes.toLocaleString()} bytes (minimum ${MIN_SIZE_LABEL})`);
  console.log(`SHA-256: ${source.sha256}`);

  if (!install) {
    console.log('No file copied. Re-run with --install to place it in the configured APK storage directory.');
    return;
  }

  const targetPath = getTargetPath();
  const targetDirectory = path.dirname(targetPath);
  if (sourcePath === targetPath) {
    console.log(`Verified APK is already at the configured destination: ${targetPath}`);
    return;
  }

  fs.mkdirSync(targetDirectory, { recursive: true });
  if (fs.existsSync(targetPath) && !replace) {
    throw new Error(`Destination already exists: ${targetPath}. Use --replace to preserve it as a timestamped backup and install this APK.`);
  }

  const tempPath = path.join(targetDirectory, `.360Auto-${process.pid}-${Date.now()}.apk.tmp`);
  let backupPath = '';
  try {
    fs.copyFileSync(sourcePath, tempPath, fs.constants.COPYFILE_EXCL);
    const copied = await inspectApkFile(tempPath);
    if (!copied.valid || copied.sha256 !== source.sha256) {
      throw new Error('Copied APK failed verification; the existing release file was not changed.');
    }

    if (fs.existsSync(targetPath)) {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      backupPath = `${targetPath}.previous-${stamp}`;
      fs.renameSync(targetPath, backupPath);
    }

    try {
      fs.renameSync(tempPath, targetPath);
    } catch (error) {
      if (backupPath && fs.existsSync(backupPath) && !fs.existsSync(targetPath)) {
        fs.renameSync(backupPath, targetPath);
      }
      throw error;
    }

    console.log(`Verified APK installed at: ${targetPath}`);
    if (backupPath) console.log(`Previous APK preserved at: ${backupPath}`);
  } finally {
    if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
  }
}

main().catch((error) => {
  console.error(error.message || error);
  process.exitCode = 1;
});
