import fs from 'node:fs';
import path from 'node:path';
import { transform } from 'esbuild';

const ROOTS = ['src', 'server', 'mobile'];
const ROOT_CONFIG_FILES = ['vite.config.js', 'capacitor.config.js'];
const EXTS = new Set(['.js', '.jsx']);
const FORBIDDEN_TS_EXTS = new Set(['.ts', '.tsx']);

function collectFiles(dir, { checkTs = false } = {}) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'data' || entry.name === 'dist' || entry.name === '.git' || entry.name === 'android') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(full, { checkTs }));
    } else {
      const ext = path.extname(entry.name);
      if (checkTs && FORBIDDEN_TS_EXTS.has(ext)) {
        results.push(full);
      } else if (!checkTs && EXTS.has(ext)) {
        results.push(full);
      }
    }
  }
  return results;
}

const tsFiles = [
  ...ROOTS.flatMap((dir) => collectFiles(dir, { checkTs: true })),
  ...fs.readdirSync('.').filter((name) => FORBIDDEN_TS_EXTS.has(path.extname(name)) || /^tsconfig.*\.json$/.test(name)),
];

let errors = 0;
if (tsFiles.length > 0) {
  errors += tsFiles.length;
  console.error(`Forbidden TypeScript files found:\n${tsFiles.join('\n')}`);
}

const files = [
  ...ROOTS.flatMap((dir) => collectFiles(dir)),
  ...ROOT_CONFIG_FILES.filter((f) => fs.existsSync(f)),
];

for (const file of files) {
  const code = fs.readFileSync(file, 'utf8');
  const loader = file.endsWith('.jsx') || file.startsWith('mobile') ? 'jsx' : 'js';
  try {
    await transform(code, { loader, sourcefile: file });
  } catch (err) {
    errors += 1;
    console.error(`Syntax error in ${file}:\n${err.message}`);
  }
}

if (errors > 0) {
  process.exit(1);
}
console.log(`Syntax check passed across ${files.length} JS/JSX files (0 TypeScript files).`);
