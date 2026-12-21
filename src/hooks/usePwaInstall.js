import { useCallback, useEffect, useState } from 'react';

let deferredInstallPrompt = null;
let appInstalled = false;
let listenersAttached = false;
const subscribers = new Set();

function isStandalone() {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (typeof navigator !== 'undefined' && navigator.standalone === true)
  );
}

function getSnapshot() {
  return {
    canInstall: Boolean(deferredInstallPrompt),
    installed: appInstalled || isStandalone(),
    isIos: typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent),
  };
}

function notifySubscribers() {
  const snapshot = getSnapshot();
  subscribers.forEach((subscriber) => subscriber(snapshot));
}

function attachInstallListeners() {
  if (listenersAttached || typeof window === 'undefined') return;
  listenersAttached = true;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    notifySubscribers();
  });
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    appInstalled = true;
    notifySubscribers();
  });
}

function subscribe(subscriber) {
  attachInstallListeners();
  subscribers.add(subscriber);
  subscriber(getSnapshot());
  return () => subscribers.delete(subscriber);
}

async function promptInstall() {
  if (!deferredInstallPrompt) return { outcome: 'unavailable' };
  const prompt = deferredInstallPrompt;
  deferredInstallPrompt = null;
  notifySubscribers();
  await prompt.prompt();
  const choice = await prompt.userChoice;
  if (choice?.outcome === 'accepted') appInstalled = true;
  notifySubscribers();
  return choice || { outcome: 'dismissed' };
}

export default function usePwaInstall() {
  const [state, setState] = useState(getSnapshot);

  useEffect(() => subscribe(setState), []);

  const install = useCallback(() => promptInstall(), []);
  return { ...state, install };
}
