import React, { useEffect, useState } from 'react';
import {
  Smartphone,
  Download,
  ShieldCheck,
  Copy,
  Check,
  Trash2,
  ArrowUpCircle,
  Save,
  Info,
  Layers,
  Terminal,
  RefreshCw,
} from 'lucide-react';
import InstallMobileAppModal from './InstallMobileAppModal.jsx';
import {
  PageHeader,
  SectionCard,
  KpiCard,
  Field,
  inputCls,
  primaryBtnCls,
  secondaryBtnCls,
  successBtnCls,
} from './ui/Primitives.jsx';
import { api } from '../services/api.js';

const STATUS_BADGE_CLS = {
  latest: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  beta: 'bg-violet-50 text-violet-700 border border-violet-200',
  archived: 'bg-slate-100 text-slate-600 border border-slate-200',
  deprecated: 'bg-rose-50 text-rose-700 border border-rose-200',
  blue: 'bg-blue-50 text-blue-700 border border-blue-200',
  violet: 'bg-violet-50 text-violet-700 border border-violet-200',
};

function StatusTag({ tone = 'archived', children }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold ${STATUS_BADGE_CLS[tone] || STATUS_BADGE_CLS.archived}`}>
      {children}
    </span>
  );
}

/**
 * Pure JS Settings -> Mobile App (APK) Release & Download Center.
 * Displays latest APK metadata, role switching summary, Android install steps,
 * Force Update toggle, configurable APK download URL, and Release History list.
 */
export default function MobileApkCenter({ data, onRefresh, onToast, onRequireAuth }) {
  const [releaseState, setReleaseState] = useState({
    config: data?.mobileAppConfig || {},
    latest: (data?.appReleases || []).find((r) => r.status === 'latest') || (data?.appReleases || [])[0] || null,
    releases: data?.appReleases || [],
    apkRelease: null,
  });
  const [configDraft, setConfigDraft] = useState({
    downloadUrl: data?.mobileAppConfig?.downloadUrl || '',
    minSupportedVersion: data?.mobileAppConfig?.minSupportedVersion || '2.0.0',
    forceUpdate: Boolean(data?.mobileAppConfig?.forceUpdate),
    buildPlatform: data?.mobileAppConfig?.buildPlatform || 'expo',
    packageId: data?.mobileAppConfig?.packageId || 'com.auto360.erp',
  });
  const [copiedKey, setCopiedKey] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [installModalTab, setInstallModalTab] = useState('apk');
  const [downloadMessage, setDownloadMessage] = useState('');
  const [search, setSearch] = useState('');

  const loadReleases = async () => {
    try {
      const res = await fetch('/api/app-releases');
      if (!res.ok) return;
      const json = await res.json();
      setReleaseState({
        config: json.config || {},
        latest: json.latest || null,
        releases: Array.isArray(json.releases) ? json.releases : [],
        apkRelease: json.apkRelease || null,
      });
      setConfigDraft({
        downloadUrl: json.config?.downloadUrl || '',
        minSupportedVersion: json.config?.minSupportedVersion || '2.0.0',
        forceUpdate: Boolean(json.config?.forceUpdate),
        buildPlatform: json.config?.buildPlatform || 'expo',
        packageId: json.config?.packageId || 'com.auto360.erp',
      });
    } catch {
      // Keep bootstrapped state if offline
    }
  };

  useEffect(() => {
    loadReleases();
  }, []);

  const latest = releaseState.latest || releaseState.releases[0] || null;
  const cfg = releaseState.config || {};
  const apkRelease = releaseState.apkRelease || null;

  const handleCopy = async (key, text) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onToast('Copied to clipboard.');
      setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      onToast('Copy unavailable in this browser context.', 'error');
    }
  };

  const handleSaveConfig = async (overrides = {}) => {
    const payload = { ...configDraft, ...overrides };
    setSavingConfig(true);
    try {
      await api.put('/app-releases/config', payload);
      setConfigDraft(payload);
      onToast(
        overrides.forceUpdate !== undefined
          ? `Force App Update turned ${overrides.forceUpdate ? 'ON' : 'OFF'}.`
          : 'Mobile App (APK) settings saved.'
      );
      await loadReleases();
      onRefresh?.();
    } catch (err) {
      if (err.status === 401) onRequireAuth?.();
      else onToast(err.message, 'error');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleDownloadApk = async (targetUrl, versionLabel = 'latest') => {
    setDownloading(true);
    setDownloadMessage('');
    try {
      const checkRes = await fetch(targetUrl, { method: 'GET', redirect: 'manual' });
      if (checkRes.type === 'opaqueredirect' || (checkRes.status >= 300 && checkRes.status < 400)) {
        const link = document.createElement('a');
        link.href = targetUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.click();
        onToast(`Opening signed APK download (v${versionLabel}).`);
      } else if (checkRes.ok) {
        const blob = await checkRes.blob();
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        const contentDisposition = checkRes.headers.get('content-disposition') || '';
        const downloadFileName = contentDisposition.match(/filename="?([^";]+)"?/i)?.[1];
        a.download = downloadFileName || apkRelease?.fileName || `360Auto-v${versionLabel}.apk`;
        a.click();
        URL.revokeObjectURL(blobUrl);
        onToast(`Downloaded ${a.download}.`);
      } else {
        const errJson = await checkRes.json().catch(() => ({}));
        const message = errJson.message || errJson.error || 'No signed APK file is hosted yet. Configure an HTTPS Download URL below or place an Admin APK in server/releases/.';
        setDownloadMessage(message);
        onToast(message, 'error');
      }
    } catch {
      // Some browsers and reverse proxies prevent fetch() from exposing a
      // manual redirect response. Let the browser follow the download route
      // directly instead of treating that as an unavailable APK endpoint.
      const link = document.createElement('a');
      link.href = new URL(targetUrl, window.location.origin).toString();
      link.rel = 'noopener noreferrer';
      link.download = apkRelease?.fileName || `360Auto-v${versionLabel}.apk`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      onToast(`Opening APK download (v${versionLabel}).`);
    } finally {
      setDownloading(false);
    }
  };

  const handlePromoteRelease = async (rel) => {
    try {
      await api.patch(`/app-releases/${rel.id}`, { status: 'latest' });
      onToast(`v${rel.versionName} is now the active Latest release.`);
      await loadReleases();
      onRefresh?.();
    } catch (err) {
      if (err.status === 401) onRequireAuth?.();
      else onToast(err.message, 'error');
    }
  };

  const handleDeleteRelease = async (rel) => {
    try {
      await api.delete(`/app-releases/${rel.id}`);
      onToast(`Removed release v${rel.versionName}.`);
      await loadReleases();
      onRefresh?.();
    } catch (err) {
      if (err.status === 401) onRequireAuth?.();
      else onToast(err.message, 'error');
    }
  };

  const filteredReleases = releaseState.releases.filter((r) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      String(r.versionName || '').toLowerCase().includes(q) ||
      String(r.buildNumber || '').toLowerCase().includes(q) ||
      String(r.notes || '').toLowerCase().includes(q) ||
      String(r.platform || '').toLowerCase().includes(q) ||
      String(r.status || '').toLowerCase().includes(q)
    );
  });

  const downloadReady = Boolean(apkRelease?.available ?? cfg.downloadReady ?? latest?.downloadReady);
  const localApkSizeBytes = Number(apkRelease?.sourceType === 'local' ? apkRelease.sizeBytes : cfg.localApkSizeBytes) || 0;
  const localApkSizeLabel = apkRelease?.sourceType === 'local'
    ? apkRelease.sizeFormatted
    : `${(localApkSizeBytes / (1024 * 1024)).toFixed(2)} MB`;
  const localApkFileName = apkRelease?.sourceType === 'local' ? apkRelease.fileName : cfg.localApkFileName;
  const localApkSha256 = apkRelease?.sourceType === 'local'
    ? apkRelease.sha256
    : cfg.localApkPresent ? cfg.localApkSha256 : '';
  const localApkPresent = apkRelease ? apkRelease.sourceType === 'local' : Boolean(cfg.localApkPresent);
  const localApkStatus = localApkPresent
    ? `Verified local APK · ${localApkSizeLabel}`
    : cfg.localApkFilePresent
      ? 'Invalid local file blocked'
      : 'Not Uploaded / Build Required';

  return (
    <div className="space-y-5">
      <PageHeader
        title="Mobile App (APK)"
        subtitle="Admin Android APK distribution, checksums, force update & CI/EAS/Capacitor build setup"
        actions={
          <button
            type="button"
            onClick={() => {
              setInstallModalTab('apk');
              setInstallModalOpen(true);
            }}
            className={successBtnCls}
          >
            <Smartphone className="w-4 h-4" />
            Install / Download App
          </button>
        }
      />

      {/* Top vibrant color-coded release KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Latest Release"
          value={latest?.versionName ? `v${latest.versionName}` : 'Not published'}
          subtitle={latest ? `Build #${latest.buildNumber || '—'} · ${latest.channel || 'production'}` : 'No release metadata'}
          icon={Smartphone}
          theme="blue"
        />
        <KpiCard
          label="Local APK Integrity"
          value={localApkPresent ? localApkSizeLabel : cfg.localApkFilePresent ? 'Invalid file' : 'Not uploaded'}
          subtitle={localApkPresent ? `Verified · ${localApkFileName || 'Admin APK'}` : cfg.localApkFilePresent ? 'Blocked from download' : 'Build required'}
          icon={Download}
          theme="emerald"
        />
        <KpiCard
          label="Package & Login Mode"
          value="Admin + Staff"
          subtitle={`Unified APK · ${cfg.packageId || 'com.auto360.erp'}`}
          icon={Layers}
          theme="indigo"
        />
        <KpiCard
          label="Force App Update"
          value={configDraft.forceUpdate ? 'Required' : 'Optional'}
          subtitle={`Min supported: v${configDraft.minSupportedVersion || '2.0.0'}`}
          icon={ShieldCheck}
          theme={configDraft.forceUpdate ? 'amber' : 'cyan'}
        />
      </div>

      {/* Clear build notice banner */}
      <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
          <Info className="w-5 h-5" />
        </div>
        <div className="text-xs text-sky-900 leading-relaxed flex-1">
          <div className="font-bold">Signed Release APKs Are Built via CI / EAS / Capacitor (Not In-Browser)</div>
          <div className="text-sky-800 mt-0.5">
            <span className="font-semibold">{localApkStatus}.</span>{' '}
            {localApkPresent
              ? <>The package <code className="font-mono bg-white/80 px-1.5 py-0.5 rounded border border-sky-200">{localApkFileName || '360Auto-Admin.apk'}</code> passed the ZIP magic and minimum-size checks.</>
              : cfg.localApkFilePresent
                ? `The local file was rejected: ${cfg.localApkReason || 'failed APK checks'}.`
                : downloadReady
                  ? 'No verified local APK is present; a valid HTTPS release URL is active.'
                  : 'No verified APK or valid HTTPS release URL is available yet.'}
            {downloadReady && cfg.apkDownloadSource === 'https' && ' Downloads redirect to the configured HTTPS release URL.'}
            {' '}The endpoint is <code className="font-mono bg-white/80 px-1.5 py-0.5 rounded border border-sky-200">/api/apk-releases/latest/download</code>.
          </div>
        </div>
        {!downloadReady && (
          <button
            type="button"
            onClick={() => {
              setInstallModalTab('pwa');
              setInstallModalOpen(true);
            }}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-white px-3.5 py-2.5 text-sm font-bold text-emerald-800 shadow-sm hover:bg-emerald-50"
          >
            <Smartphone className="h-4 w-4" /> Install Web App (PWA)
          </button>
        )}
      </div>

      {/* Checksum + Download URL + Force Update Configuration */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <SectionCard
          title="APK Distribution & Force Update"
          subtitle="Configure backend download target and minimum Android app version"
          className="xl:col-span-2"
        >
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div className="md:col-span-2">
                <Field
                  label="Configured APK Download URL (HTTPS)"
                  hint="Optional redirect target when APK is hosted on EAS / S3 / GCS / GitHub"
                >
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      className={inputCls}
                      placeholder="https://expo.dev/artifacts/eas/.../360Auto.apk"
                      value={configDraft.downloadUrl}
                      onChange={(e) => setConfigDraft({ ...configDraft, downloadUrl: e.target.value })}
                    />
                    <button
                      type="button"
                      onClick={() => handleCopy('endpoint', `${window.location.origin}/api/apk-releases/latest/download`)}
                      className={`${secondaryBtnCls} shrink-0`}
                      title="Copy backend download endpoint"
                    >
                      {copiedKey === 'endpoint' ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                      Copy API URL
                    </button>
                  </div>
                </Field>
              </div>

              <Field label="Minimum Supported Version" hint="Older builds prompt upgrade when Force Update is ON">
                <input
                  className={inputCls}
                  value={configDraft.minSupportedVersion}
                  onChange={(e) => setConfigDraft({ ...configDraft, minSupportedVersion: e.target.value })}
                  placeholder="2.0.0"
                />
              </Field>

              <Field label="Android Build Pipeline (Pure JS)">
                <select
                  className={inputCls}
                  value={configDraft.buildPlatform}
                  onChange={(e) => setConfigDraft({ ...configDraft, buildPlatform: e.target.value })}
                >
                  <option value="expo">Option A: React Native (Expo JS) + EAS APK</option>
                  <option value="capacitor">Option B: Capacitor JS Web Wrapper APK</option>
                </select>
              </Field>
            </div>

            {/* SHA-256 Checksum Display */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Verified Local APK SHA-256
                </span>
                <button
                  type="button"
                  disabled={!localApkSha256}
                  onClick={() => handleCopy('sha256', localApkSha256)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:text-blue-800 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {copiedKey === 'sha256' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'sha256' ? 'Copied' : 'Copy Verified SHA-256'}
                </button>
              </div>
              <div className="font-mono text-[11.5px] text-slate-800 break-all bg-white border border-slate-200 rounded-lg px-3 py-2">
                {localApkSha256 || (cfg.localApkFilePresent ? 'Local file failed verification; checksum not published.' : 'No verified local APK is uploaded.')}
              </div>
            </div>

            {/* Force App Update Toggle Row */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border border-amber-200 bg-amber-50/70">
              <div>
                <div className="text-xs font-bold text-amber-950">Force App Update</div>
                <div className="text-[11px] text-amber-800 mt-0.5">
                  When enabled, Android apps older than <span className="font-mono font-semibold">v{configDraft.minSupportedVersion || '2.0.0'}</span> must install the latest APK before collecting EMIs.
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  role="switch"
                  aria-checked={configDraft.forceUpdate}
                  aria-label="Force App Update"
                  disabled={savingConfig}
                  onClick={() => handleSaveConfig({ forceUpdate: !configDraft.forceUpdate })}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                    configDraft.forceUpdate ? 'bg-amber-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                      configDraft.forceUpdate ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={() => handleSaveConfig()}
                  className={primaryBtnCls}
                >
                  <Save className="w-4 h-4" /> Save
                </button>
              </div>
            </div>
          </div>
        </SectionCard>

        {/* Role Access Summary & Android Install Steps */}
        <div className="space-y-4">
          <SectionCard title="Unified Role Access Summary" subtitle="One APK switches UI automatically on login">
            <div className="space-y-2.5 text-xs">
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                <div className="font-bold text-blue-900">Admin / Superadmin / Manager</div>
                <p className="text-[11px] text-blue-800 mt-0.5">
                  Live KPI dashboard, Cash-in-Hand & Bank balances, approvals queue, seized yard status, and branch-wise collections.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                <div className="font-bold text-emerald-900">Staff / Collection Agent</div>
                <p className="text-[11px] text-emerald-800 mt-0.5">
                  Daily beat list, EMI payment entry (Cash / UPI / Split), SQLite offline queue sync, GPS check-in, and 58mm/80mm Bluetooth thermal receipts.
                </p>
              </div>
            </div>
          </SectionCard>

          <SectionCard title="Android Install Instructions">
            <ol className="space-y-2 text-[11.5px] text-slate-700 list-decimal pl-4">
              <li>Tap <strong>Download Admin App (APK)</strong> on the Android phone.</li>
              <li>Open <strong>Settings → Apps → Special app access → Install unknown apps</strong> and allow your browser or File Manager.</li>
              <li>Tap the downloaded Admin APK and choose <strong>Install</strong> (or <strong>Update</strong>).</li>
              <li>Verify the SHA-256 checksum matches the value shown here when distributing via enterprise MDM.</li>
            </ol>
          </SectionCard>
        </div>
      </div>

      {/* Pure JS Build Options Reference */}
      <SectionCard
        title="Companion Android Build Setup (Pure JavaScript — Zero TypeScript)"
        subtitle="Ready-to-run configuration files committed inside this repository"
        right={<Terminal className="w-4 h-4 text-blue-600" />}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-2xl border border-blue-200 bg-blue-50/50 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="font-bold text-blue-900">Option A (Recommended): React Native / Expo JS</div>
              <StatusTag tone="blue">SQLite + BT Print</StatusTag>
            </div>
            <p className="text-[11px] text-blue-800">
              Pure JS configs: <code className="font-mono bg-white px-1 rounded">mobile/app.config.js</code> &amp; <code className="font-mono bg-white px-1 rounded">mobile/eas.json</code> (<code className="font-mono">android.buildType: &quot;apk&quot;</code>).
            </p>
            <pre className="bg-white border border-blue-200 rounded-xl p-2.5 text-[11px] font-mono text-slate-800 overflow-x-auto">{`cd mobile
npm install
npx eas build -p android --profile preview`}</pre>
          </div>

          <div className="p-4 rounded-2xl border border-violet-200 bg-violet-50/50 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="font-bold text-violet-900">Option B (Web Wrapper): Capacitor JS</div>
              <StatusTag tone="violet">React JSX Build</StatusTag>
            </div>
            <p className="text-[11px] text-violet-800 leading-relaxed">
              Pure JS configs: <code className="font-mono bg-white px-1 rounded">capacitor.config.js</code> &amp; <code className="font-mono bg-white px-1 rounded">capacitor.config.json</code>{' '}wrapping{' '}<code className="font-mono bg-white px-1 rounded">dist/</code>.
            </p>
            <pre className="bg-white border border-violet-200 rounded-xl p-2.5 text-[11px] font-mono text-slate-800 overflow-x-auto">{`npm run build
npx cap add android && npx cap sync android
cd android && ./gradlew assembleRelease`}</pre>
          </div>
        </div>
      </SectionCard>

      {/* Release History List View */}
      <SectionCard
        title="Release History"
        subtitle={`${filteredReleases.length} recorded Android APK release(s)`}
        right={
          <div className="flex items-center gap-2">
            <input
              className={`${inputCls} w-52 py-1.5`}
              placeholder="Search version, notes..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button
              type="button"
              onClick={loadReleases}
              className={`${secondaryBtnCls} py-1.5`}
              title="Refresh release list"
              aria-label="Refresh release list"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 text-left">
                <th className="py-2.5 pr-3 font-semibold">Version</th>
                <th className="py-2.5 pr-3 font-semibold">Release Notes &amp; Platform</th>
                <th className="py-2.5 pr-3 font-semibold">Uploaded Date</th>
                <th className="py-2.5 pr-3 font-semibold">Status</th>
                <th className="py-2.5 text-right font-semibold">Download &amp; Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredReleases.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    No matching APK releases found.
                  </td>
                </tr>
              ) : (
                filteredReleases.map((rel) => (
                  <tr key={rel.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-3 align-top whitespace-nowrap">
                      <div className="font-mono font-bold text-slate-900">v{rel.versionName}</div>
                      <div className="text-[11px] text-slate-500">Build #{rel.buildNumber || '—'}</div>
                    </td>
                    <td className="py-3 pr-3 align-top max-w-md">
                      <div className="text-slate-800 leading-relaxed">{rel.notes}</div>
                      <div className="text-[10.5px] text-slate-500 mt-1 font-mono truncate">
                        {rel.platform} · {rel.downloadReady ? 'Download available' : 'APK not hosted'}
                      </div>
                    </td>
                    <td className="py-3 pr-3 align-top whitespace-nowrap text-slate-700">
                      <div>{rel.releaseDate}</div>
                      <div className="text-[10.5px] text-slate-500">{rel.uploadedBy || 'Admin'}</div>
                    </td>
                    <td className="py-3 pr-3 align-top whitespace-nowrap">
                      <StatusTag tone={rel.status}>
                        {rel.status ? `${rel.status.charAt(0).toUpperCase()}${rel.status.slice(1)}` : 'Archived'}
                      </StatusTag>
                    </td>
                    <td className="py-3 text-right align-top whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            handleDownloadApk(
                              rel.status === 'latest' ? '/api/apk-releases/latest/download' : `/api/app-releases/${rel.id}/download`,
                              rel.versionName
                            )
                          }
                          disabled={downloading || !rel.downloadReady}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold hover:bg-emerald-100 cursor-pointer"
                          aria-label={`Download APK v${rel.versionName}`}
                        >
                          <Download className="w-3.5 h-3.5" /> APK
                        </button>
                        {rel.status !== 'latest' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handlePromoteRelease(rel)}
                              title="Set as Latest"
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 font-semibold hover:bg-blue-100 cursor-pointer"
                            >
                              <ArrowUpCircle className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteRelease(rel)}
                              title={`Delete v${rel.versionName}`}
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-semibold hover:bg-rose-100 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <InstallMobileAppModal
        open={installModalOpen}
        onClose={() => setInstallModalOpen(false)}
        defaultTab={installModalTab}
        config={cfg}
        apkRelease={apkRelease}
        latest={latest}
        configuredDownloadUrl={configDraft.downloadUrl}
        downloadReady={downloadReady}
        downloading={downloading}
        downloadMessage={downloadMessage}
        onDownload={handleDownloadApk}
        onCopyLink={(url) => handleCopy('install-link', url)}
        copied={copiedKey === 'install-link'}
      />
    </div>
  );
}
