import React, { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import usePwaInstall from '../hooks/usePwaInstall.js';

export default function InstallWebAppPrompt() {
  const { canInstall, installed, isIos, install } = usePwaInstall();
  const [dismissed, setDismissed] = useState(false);
  const [installError, setInstallError] = useState('');

  useEffect(() => {
    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js')
        .catch((error) => {
          console.error('360Auto service worker registration failed:', error);
        });
    }
  }, []);

  useEffect(() => {
    if (canInstall || (isIos && !installed)) setDismissed(false);
  }, [canInstall, installed, isIos]);

  const handleInstall = async () => {
    setInstallError('');
    try {
      const choice = await install();
      if (choice.outcome !== 'accepted') {
        setInstallError('You can install 360Auto later from your browser menu.');
      }
    } catch (error) {
      setInstallError(error.message || 'The install prompt could not be opened.');
    }
  };

  const showIosHelp = isIos && !installed;
  if (dismissed || installed || (!canInstall && !showIosHelp && !installError)) return null;

  return (
    <aside
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[60] w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-blue-200 bg-white/95 p-4 text-slate-800 shadow-[0_16px_44px_rgba(30,64,175,0.18)] backdrop-blur-xl"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
          <Download className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold text-slate-900">Install Web App</div>
          {canInstall ? (
            <p className="mt-1 text-xs leading-relaxed text-slate-600">Add 360Auto to your device for quick, app-like access.</p>
          ) : (
            <p className="mt-1 text-xs leading-relaxed text-slate-600">Tap Share, then choose Add to Home Screen to install 360Auto.</p>
          )}
          {installError && <p className="mt-2 text-xs font-medium text-rose-700">{installError}</p>}
          {canInstall && (
            <button
              type="button"
              onClick={handleInstall}
              className="mt-3 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
            >
              <Download className="h-3.5 w-3.5" />
              Install Web App
            </button>
          )}
        </div>
        <button
          type="button"
          aria-label="Dismiss install prompt"
          onClick={() => setDismissed(true)}
          className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </aside>
  );
}
