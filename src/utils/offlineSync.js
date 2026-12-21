/**
 * 360Auto — Local-First Offline Cache & Sync Queue (IndexedDB)
 * Queues receipts and follow-up notes while offline with idempotency clientUuid keys.
 */

const DB_NAME = '360auto_offline_db';
const DB_VERSION = 1;
const STORE_CACHE = 'app_cache';
const STORE_QUEUE = 'pending_queue';

function hasIndexedDb() {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openOfflineDb() {
  return new Promise((resolve, reject) => {
    if (!hasIndexedDb()) {
      resolve(null);
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_CACHE)) {
        db.createObjectStore(STORE_CACHE, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        db.createObjectStore(STORE_QUEUE, { keyPath: 'clientUuid' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function generateClientUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `off-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

export async function cacheAppState(snapshot) {
  try {
    const db = await openOfflineDb();
    if (!db) return;
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_CACHE, 'readwrite');
      tx.objectStore(STORE_CACHE).put({
        key: 'erp_state',
        snapshot,
        savedAt: new Date().toISOString(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Silent fallback when storage quota is unavailable
  }
}

export async function getCachedAppState() {
  try {
    const db = await openOfflineDb();
    if (!db) return null;
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_CACHE, 'readonly');
      const req = tx.objectStore(STORE_CACHE).get('erp_state');
      req.onsuccess = () => resolve(req.result?.snapshot || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function queueOfflineAction({ actionType, payload, summaryLabel, branchId, bookType, userId }) {
  const clientUuid = payload?.clientUuid || payload?.client_uuid || generateClientUuid();
  const entry = {
    clientUuid,
    branchId: String(branchId || payload?.branchId || ''),
    bookType: bookType === 'unaccounted' || payload?.bookType === 'unaccounted' ? 'unaccounted' : 'accounted',
    userId: String(userId || ''),
    actionType, // 'receipt' | 'followup'
    payload: {
      ...payload,
      branchId: String(branchId || payload?.branchId || ''),
      bookType: bookType === 'unaccounted' || payload?.bookType === 'unaccounted' ? 'unaccounted' : 'accounted',
      clientUuid,
      client_uuid: clientUuid,
    },
    summaryLabel: summaryLabel || actionType,
    queuedAt: new Date().toISOString(),
    status: 'pending',
  };
  const db = await openOfflineDb();
  if (!db) return entry;
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_QUEUE, 'readwrite');
    tx.objectStore(STORE_QUEUE).put(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return entry;
}

export async function getPendingQueue() {
  try {
    const db = await openOfflineDb();
    if (!db) return [];
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, 'readonly');
      const req = tx.objectStore(STORE_QUEUE).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function removePendingItem(clientUuid) {
  const db = await openOfflineDb();
  if (!db) return;
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_QUEUE, 'readwrite');
    tx.objectStore(STORE_QUEUE).delete(clientUuid);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function queueItemMatchesScope(item, scope = {}) {
  return Boolean(scope.branchId && scope.userId && item?.branchId && item?.userId)
    && String(item.branchId) === String(scope.branchId)
    && String(item.userId) === String(scope.userId)
    && (item.bookType || 'accounted') === (scope.bookType || 'accounted');
}

export async function syncQueueNow(api, scope = {}) {
  const queue = await getPendingQueue();
  if (!queue.length) return { synced: 0, conflicts: 0, failed: 0, remaining: 0 };

  let synced = 0;
  let conflicts = 0;
  let failed = 0;

  for (const item of queue) {
    if (!queueItemMatchesScope(item, scope)) {
      failed += 1;
      continue;
    }
    try {
      if (item.actionType === 'receipt') {
        const res = await api.post('/receipts', {
          ...item.payload,
          clientUuid: item.clientUuid,
          client_uuid: item.clientUuid,
          syncSource: 'offline_sync',
        });
        if (res?.conflict) conflicts += 1;
        else synced += 1;
        await removePendingItem(item.clientUuid);
      } else if (item.actionType === 'followup') {
        await api.post('/followups', { ...item.payload, clientUuid: item.clientUuid, client_uuid: item.clientUuid });
        synced += 1;
        await removePendingItem(item.clientUuid);
      } else {
        await removePendingItem(item.clientUuid);
      }
    } catch {
      failed += 1;
    }
  }

  const remaining = (await getPendingQueue()).length;
  return { synced, conflicts, failed, remaining };
}
