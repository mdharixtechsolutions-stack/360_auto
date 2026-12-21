import { getDb, saveDb } from '../db/mysql.js';

export function getState() {
  return getDb();
}

export function persistState() {
  return saveDb();
}
