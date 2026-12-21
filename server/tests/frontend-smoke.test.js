import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const distPath = path.resolve('dist');

test('production build contains referenced JS and CSS assets', { skip: !fs.existsSync(path.join(distPath, 'index.html')) }, () => {
  const html = fs.readFileSync(path.join(distPath, 'index.html'), 'utf8');
  const assets = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map((match) => match[1]);
  assert.ok(assets.length >= 2, 'expected JS and CSS bundles in dist/index.html');
  for (const asset of assets) {
    assert.ok(fs.existsSync(path.join(distPath, asset.replace(/^\//, ''))), `missing built asset ${asset}`);
  }
});

test('view source retains print and export actions', () => {
  const views = ['DashboardView.jsx', 'ReportsViews.jsx', 'AccountsViews.jsx'];
  const content = views
    .map((file) => fs.readFileSync(path.resolve('src/views', file), 'utf8'))
    .join('\n');
  assert.match(content, /window\.print\(\)/);
  assert.match(content, /downloadCsv/);
});

test('production build contains installable PWA manifest, worker, and icon', { skip: !fs.existsSync(path.join(distPath, 'manifest.webmanifest')) }, () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(distPath, 'manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.icons.some((icon) => icon.sizes === '192x192'));
  assert.ok(manifest.icons.some((icon) => icon.sizes === '512x512'));
  assert.ok(fs.existsSync(path.join(distPath, 'sw.js')));
  assert.ok(fs.existsSync(path.join(distPath, 'pwa-icon.svg')));
});

test('APK page, branding controls, KPI cards, and login match requested UI behavior', () => {
  const read = (file) => fs.readFileSync(path.resolve(file), 'utf8');
  const apk = read('src/components/MobileApkCenter.jsx');
  const settings = read('src/views/SettingsViews.jsx');
  const primitives = read('src/components/ui/Primitives.jsx');
  const login = read('src/components/LoginPage.jsx');
  const installPrompt = read('src/components/InstallWebAppPrompt.jsx');
  const pwaInstall = read('src/hooks/usePwaInstall.js');
  const installModal = read('src/components/InstallMobileAppModal.jsx');
  const backend = read('server/index.js');
  const apkVerifier = read('scripts/verify-apk.js');

  assert.doesNotMatch(apk, /Create New/);
  assert.match(apk, /Verified Local APK SHA-256/);
  assert.match(apk, /Not Uploaded \/ Build Required/);
  assert.match(settings, /settings\/company\/logo/);
  assert.match(settings, /Company Logo/);
  assert.doesNotMatch(primitives, /border-l-4/);
  assert.match(primitives, /opacity-\[0\.09\]/);
  assert.match(login, /backdrop-blur-xl/);
  assert.match(login, /type=\{showPassword \? 'text' : 'password'\}/);
  assert.match(pwaInstall, /beforeinstallprompt/);
  assert.match(installPrompt, /Install Web App/);
  assert.match(installModal, /Android APK Package/);
  assert.match(installModal, /Progressive Web App \(PWA\)/);
  assert.match(installModal, /Download Admin App \(APK\)/);
  assert.doesNotMatch(installModal, /Customer App APK/);
  assert.match(installModal, /disabled=\{downloading \|\| !downloadReady\}/);
  assert.match(installModal, /Use PWA Install/);
  assert.match(backend, /\/api\/apk-releases\/latest\/download/);
  assert.match(apkVerifier, /SHA-256/);
});

test('authenticated workspace exposes branch and authorized accounting-book switching', () => {
  const app = fs.readFileSync(path.resolve('src/App.jsx'), 'utf8');
  const backend = fs.readFileSync(path.resolve('server/index.js'), 'utf8');
  assert.match(app, /aria-label="Active branch"/);
  assert.match(app, /aria-label="Accounting book"/);
  assert.match(app, /api\.post\('\/auth\/context'/);
  assert.match(backend, /app\.post\('\/api\/auth\/context', authenticate/);
  assert.match(backend, /allowedBookTypes: req\.user\.canAccessUnaccounted/);
});
