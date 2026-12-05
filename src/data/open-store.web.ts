import { MemoryStore } from './memory-store';
import type { LocalStore } from './types';
import { storageKeyForUser } from './user-scope';

/**
 * Web implementation: an in-memory store persisted to localStorage under a
 * per-account key. (expo-sqlite on web needs extra server headers, so the
 * starter keeps web simple. Native builds use SQLite.)
 */
function getLocalStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export async function openLocalStore(userId: string): Promise<LocalStore> {
  const key = storageKeyForUser(userId, 'store');
  const storage = getLocalStorage();
  let snapshot = null;
  try {
    snapshot = storage ? JSON.parse(storage.getItem(key) ?? 'null') : null;
  } catch {
    snapshot = null;
  }
  return new MemoryStore(userId, snapshot, (next) => {
    try {
      storage?.setItem(key, JSON.stringify(next));
    } catch {
      // Storage full or unavailable: keep working in memory.
    }
  });
}

export async function deleteLocalStore(userId: string): Promise<void> {
  getLocalStorage()?.removeItem(storageKeyForUser(userId, 'store'));
}
