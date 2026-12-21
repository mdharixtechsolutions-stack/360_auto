import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Modal } from './ui/DataWidgets.jsx';
import usePwaInstall from '../hooks/usePwaInstall.js';

const APK_DOWNLOAD_PATH = '/api/apk-releases/latest/download';

function getAbsoluteUrl(path) {
  try {
    return new URL(path || APK_DOWNLOAD_PATH, window.location.origin).toString();
  } catch {
    return `${window.location.origin}${APK_DOWNLOAD_PATH}`;
  }
}

export default function InstallMobileAppModal({
  open,
  onClose,
  defaultTab = 'apk',
  config,
  apkRelease,
  latest,
  configuredDownloadUrl,
  downloadReady,
  downloading,
  downloadMessage,
  onDownload,
  onCopyLink,
  copied,
}) {
  const [activeTab, setActiveTab] = useState('apk');
  const [installError, setInstallError] = useState('');
  const { canInstall, installed, isIos, install } = usePwaInstall();
  const apkUrl = getAbsoluteUrl(apkRelease?.downloadUrl || config?.effectiveDownloadUrl || latest?.downloadUrl || configuredDownloadUrl);
  const hasLocalApk = apkRelease?.sourceType === 'local' || (!apkRelease && config?.localApkPresent);
  const apkFileName = apkRelease?.fileName || config?.localApkFileName || latest?.fileName || '360Auto-Admin.apk';
  const apkFileSize = hasLocalApk
    ? apkRelease?.sizeFormatted || latest?.fileSize || `${(Number(config?.localApkSizeBytes) / (1024 * 1024)).toFixed(2)} MB`
    : apkRelease?.sourceType === 'https' || config?.apkDownloadSource === 'https'
      ? 'Provided by HTTPS host'
      : 'Not available';
  const apkSha256 = hasLocalApk
    ? apkRelease?.sha256 || config?.localApkSha256 || latest?.sha256
    : '';

  useEffect(() => {
    if (open) setActiveTab(defaultTab);
  }, [open, defaultTab]);

  const handleInstall = async () => {
    setInstallError('');
    try {
      const result = await install();
      if (result.outcome === 'unavailable') {
        setInstallError('The browser install prompt is unavailable. Use the browser instructions below.');
      } else if (result.outcome !== 'accepted') {
        setInstallError('Installation was cancelled. You can install 360Auto later from your browser menu.');
      }
    } catch (error) {
      setInstallError(error.message || 'The install prompt could not be opened.');
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Install / Mobile APK"
      subtitle="Choose the Admin Android package or install 360Auto as a web app."
      maxWidth="max-w-3xl"
    >
      <div className="space-y-5">
        <div role="tablist" aria-label="Install options" className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            role="tab"
            id="install-tab-apk"
            aria-controls="install-panel-apk"
            aria-selected={activeTab === 'apk'}
            onClick={() => setActiveTab('apk')}
            className={`rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors ${
              activeTab === 'apk' ? 'bg-white text-blue-800 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Android APK Package
          </button>
          <button
            type="button"
            role="tab"
            id="install-tab-pwa"
            aria-controls="install-panel-pwa"
            aria-selected={activeTab === 'pwa'}
            onClick={() => setActiveTab('pwa')}
            className={`rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors ${
              activeTab === 'pwa'
                ? 'bg-white text-emerald-800 shadow-sm'
                : !downloadReady
                  ? 'text-emerald-800 ring-1 ring-inset ring-emerald-200 hover:bg-emerald-50'
                  : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Progressive Web App (PWA){!downloadReady ? ' · Ready now' : ''}
          </button>
        </div>

        {activeTab === 'apk' ? (
          <section
            role="tabpanel"
            id="install-panel-apk"
            aria-labelledby="install-tab-apk"
            className="space-y-4"
          >
            <div className="grid gap-4 md:grid-cols-[1fr_auto]">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Metadata label="Package name" value={config?.packageId || 'com.auto360.erp'} />
                <Metadata label="Version / Build" value={latest ? `v${latest.versionName || '—'} / #${latest.buildNumber || '—'}` : 'Not published'} />
                <Metadata label="Platform" value="Android 8.0 to 14+" />
                <Metadata label="Architecture" value="Universal · arm64 / x86" />
                <Metadata label="APK file" value={apkFileName} />
                <Metadata label="File size" value={apkFileSize} />
              </div>
              <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-3">
                <QRCodeSVG
                  value={apkUrl}
                  size={132}
                  level="M"
                  includeMargin
                  aria-label="QR code for Admin APK download"
                />
                <span className="mt-1 text-[11px] font-medium text-slate-500">Scan to download APK</span>
              </div>
            </div>

            {!downloadReady && (
              <div role="status" className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="font-bold">{config?.localApkFilePresent ? 'Invalid APK blocked from download.' : 'Not Uploaded / Build Required.'}</div>
                  <p className="mt-1 text-xs leading-relaxed">
                    {config?.localApkFilePresent && config?.localApkReason
                      ? config.localApkReason
                      : 'Upload a verified APK to APK_STORAGE_DIR (server/releases/ by default) or configure a valid HTTPS release URL. Use the PWA installer as the immediate alternative.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('pwa')}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-emerald-300 bg-white px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-50"
                >
                  <Sparkles className="h-3.5 w-3.5" /> Use PWA Install
                </button>
              </div>
            )}
            {hasLocalApk && (
              <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
                <div className="text-sm font-bold text-emerald-900">
                  Local APK verified · {apkFileSize}
                </div>
                <div className="mt-1 break-all font-mono text-[11px] text-emerald-800">
                  SHA-256: {apkSha256}
                </div>
              </div>
            )}
            {!hasLocalApk && downloadReady && (apkRelease?.sourceType === 'https' || config?.apkDownloadSource === 'https') && (
              <div role="status" className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
                {config?.localApkFilePresent && config?.localApkReason
                  ? `Local file blocked: ${config.localApkReason} `
                  : 'Local APK is not verified. '}
                Distribution is available through the configured HTTPS release URL.
              </div>
            )}
            {downloadMessage && (
              <div role="status" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                {downloadMessage}
              </div>
            )}

            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-4">
                <div className="mb-2 flex items-center gap-2 text-sm font-bold text-blue-900">
                  <Smartphone className="h-4 w-4" /> Android installation
                </div>
                <ol className="list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-slate-700">
                  <li>Download the Admin APK on the Android device.</li>
                  <li>Allow your browser or file manager to install unknown apps when prompted.</li>
                  <li>Open the downloaded APK and select <strong>Install</strong> or <strong>Update</strong>.</li>
                </ol>
              </div>
              <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div>
                  <div className="text-sm font-bold text-slate-900">Admin distribution link</div>
                  <div className="mt-1 break-all font-mono text-[11px] text-slate-600">{apkUrl}</div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onDownload?.(APK_DOWNLOAD_PATH, latest?.versionName || 'latest')}
                    disabled={downloading || !downloadReady}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-3.5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Download className="h-4 w-4" />
                    {downloading ? 'Checking APK…' : 'Download Admin App (APK)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onCopyLink?.(apkUrl)}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                    {copied ? 'Copied' : 'Copy Download Link'}
                  </button>
                </div>
              </div>
            </div>
          </section>
        ) : (
          <section
            role="tabpanel"
            id="install-panel-pwa"
            aria-labelledby="install-tab-pwa"
            className="space-y-4"
          >
            <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-cyan-50 p-5">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                  <Sparkles className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="text-base font-bold text-slate-900">Install 360Auto Web App</h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">
                    Add the current 360Auto site to your device for quick, app-like access. Your account permissions remain unchanged.
                  </p>
                  {installed && (
                    <p className="mt-3 rounded-lg border border-emerald-200 bg-white/80 px-3 py-2 text-sm font-semibold text-emerald-800">
                      360Auto is already installed on this device.
                    </p>
                  )}
                  {canInstall && !installed && (
                    <button
                      type="button"
                      onClick={handleInstall}
                      className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-emerald-700"
                    >
                      <Download className="h-4 w-4" /> Install Web App
                    </button>
                  )}
                  {installError && <p role="alert" className="mt-3 text-sm font-medium text-rose-700">{installError}</p>}
                </div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <InstallInstruction title="Chrome / Edge on desktop" text="Open the browser menu and choose Install 360Auto, Install page as app, or Add to desktop." />
              <InstallInstruction title="Android" text="In Chrome, open the menu (⋮) and choose Install app or Add to Home screen." />
              <InstallInstruction title="iPhone / iPad" text="In Safari, tap Share, then choose Add to Home Screen." />
              <InstallInstruction title="Prompt unavailable?" text="Confirm the site is served over HTTPS (or localhost), then use the browser menu instructions for your device." />
            </div>
            <a
              href={window.location.origin}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-800"
            >
              Open current web app <ExternalLink className="h-3.5 w-3.5" />
            </a>
            {isIos && !canInstall && !installed && (
              <p className="text-xs font-medium text-blue-800">On this Apple device, use Safari’s Share menu to add 360Auto to your Home Screen.</p>
            )}
          </section>
        )}
      </div>
    </Modal>
  );
}

function Metadata({ label, value }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 break-all text-sm font-bold text-slate-900">{value}</div>
    </div>
  );
}

function InstallInstruction({ title, text }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3.5">
      <div className="text-sm font-bold text-slate-900">{title}</div>
      <p className="mt-1 text-xs leading-relaxed text-slate-600">{text}</p>
    </div>
  );
}
