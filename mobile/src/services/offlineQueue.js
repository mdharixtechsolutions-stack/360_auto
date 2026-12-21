import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { mobileRequest } from './api';

const QUEUE_KEY = '360auto_offline_queue_v1';
let sqliteDb = null;

export function generateMobileClientUuid() {
  return `MOB-${Date.now()}-${Math.random().toString(16).slice(2, 12)}`;
}

/**
 * Lazily opens SQLite offline queue database when running in an Expo EAS / APK build,
 * falling back cleanly to AsyncStorage when running in restricted environments.
 */
async function getSqliteDb() {
  if (sqliteDb) return sqliteDb;
  try {
    const SQLite = require('expo-sqlite');
    if (SQLite && typeof SQLite.openDatabaseAsync === 'function') {
      const db = await SQLite.openDatabaseAsync('360auto_offline.db');
      await db.execAsync(
        'CREATE TABLE IF NOT EXISTS offline_queue (client_event_id TEXT PRIMARY KEY, event_type TEXT NOT NULL, payload TEXT NOT NULL, created_at TEXT NOT NULL);'
      );
      sqliteDb = db;
      return db;
    }
  } catch {
    // Fallback to AsyncStorage
  }
  return null;
}

export async function enqueueOfflineEvent(eventType, payload) {
  const clientEventId = payload?.clientUuid || payload?.client_uuid || generateMobileClientUuid();
  const item = {
    clientEventId,
    eventType,
    payload: { ...payload, clientUuid: clientEventId, client_uuid: clientEventId },
    createdAt: new Date().toISOString(),
  };

  const db = await getSqliteDb();
  if (db) {
    await db.runAsync(
      'INSERT INTO offline_queue (client_event_id, event_type, payload, created_at) VALUES (?, ?, ?, ?);',
      item.clientEventId,
      item.eventType,
      JSON.stringify(item.payload),
      item.createdAt
    );
    return item;
  }

  const raw = await AsyncStorage.getItem(QUEUE_KEY);
  const list = raw ? JSON.parse(raw) : [];
  list.push(item);
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(list));
  return item;
}

export async function getQueuedEvents() {
  const db = await getSqliteDb();
  let sqliteEvents = [];
  if (db) {
    const rows = await db.getAllAsync('SELECT * FROM offline_queue ORDER BY created_at ASC;');
    sqliteEvents = rows.map((row) => ({
      clientEventId: row.client_event_id,
      eventType: row.event_type,
      payload: JSON.parse(row.payload || '{}'),
      createdAt: row.created_at,
    }));
  }
  const raw = await AsyncStorage.getItem(QUEUE_KEY);
  const storedEvents = raw ? JSON.parse(raw) : [];
  const seen = new Set(sqliteEvents.map((event) => event.clientEventId));
  return [...sqliteEvents, ...storedEvents.filter((event) => !seen.has(event.clientEventId))]
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
}

export async function flushOfflineQueue() {
  const list = await getQueuedEvents();
  let syncedCount = 0;
  let conflictCount = 0;
  let failedCount = 0;
  const errors = [];
  for (const event of list) {
    const endpoint = event.eventType === 'receipt'
      ? '/api/receipts'
      : event.eventType === 'followup'
        ? '/api/followups'
        : null;
    if (!endpoint) {
      failedCount += 1;
      errors.push(`${event.clientEventId}: unsupported event type "${event.eventType}"`);
      continue;
    }
    try {
      const clientUuid = event.clientEventId;
      const result = await mobileRequest(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          ...event.payload,
          clientUuid,
          client_uuid: clientUuid,
          ...(event.eventType === 'receipt' ? { syncSource: 'offline_sync' } : {}),
        }),
      });
      if (result?.conflict) conflictCount += 1;
      await removeQueuedEvent(clientUuid);
      syncedCount += 1;
    } catch (error) {
      failedCount += 1;
      errors.push(`${event.clientEventId}: ${error.message}`);
    }
  }
  return {
    syncedCount,
    conflictCount,
    failedCount,
    remainingCount: (await getQueuedEvents()).length,
    errors,
  };
}

async function removeQueuedEvent(clientEventId) {
  const db = await getSqliteDb();
  if (db) {
    await db.runAsync('DELETE FROM offline_queue WHERE client_event_id = ?;', clientEventId);
  }
  const raw = await AsyncStorage.getItem(QUEUE_KEY);
  if (!raw) return;
  const events = JSON.parse(raw);
  await AsyncStorage.setItem(
    QUEUE_KEY,
    JSON.stringify(events.filter((event) => event.clientEventId !== clientEventId)),
  );
}

/**
 * Compares semver strings (returns negative if a < b, 0 if equal, positive if a > b).
 */
export function compareVersions(a, b) {
  const pa = String(a || '0.0.0').split('.').map((n) => Number(n) || 0);
  const pb = String(b || '0.0.0').split('.').map((n) => Number(n) || 0);
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  }
  return 0;
}

export async function checkForAppUpdate() {
  const installedVersion = Constants.expoConfig?.version || '2.1.0';
  const info = await mobileRequest('/api/app-releases');
  const minVersion = info?.config?.minSupportedVersion || '2.0.0';
  const forceUpdate = Boolean(info?.config?.forceUpdate) && compareVersions(installedVersion, minVersion) < 0;
  return {
    installedVersion,
    latestVersion: info?.latest?.versionName || installedVersion,
    minSupportedVersion: minVersion,
    forceUpdate,
    downloadUrl: info?.config?.effectiveDownloadUrl || '',
    notes: info?.latest?.notes || '',
  };
}
