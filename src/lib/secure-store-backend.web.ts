import { createMemoryBackend, type KeyValueBackend } from './secure-storage';

/**
 * Browsers have no hardware-backed secret storage, so on web the session is
 * kept in localStorage, which is the default for Supabase web apps. Native
 * builds use the Keychain / Keystore instead (see secure-store-backend.ts).
 */
function getLocalStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

const fallback = createMemoryBackend();

export const secureStoreBackend: KeyValueBackend = {
  async getItem(key) {
    const storage = getLocalStorage();
    return storage ? storage.getItem(key) : fallback.getItem(key);
  },
  async setItem(key, value) {
    const storage = getLocalStorage();
    if (storage) storage.setItem(key, value);
    else await fallback.setItem(key, value);
  },
  async removeItem(key) {
    const storage = getLocalStorage();
    if (storage) storage.removeItem(key);
    else await fallback.removeItem(key);
  },
};
