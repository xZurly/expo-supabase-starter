import * as SecureStore from 'expo-secure-store';

import type { KeyValueBackend } from './secure-storage';

/**
 * iOS: values live in the Keychain, readable after the first unlock (so token
 * refresh still works in the background) and never restored onto another device.
 * Android: values are encrypted with a key held in the Android Keystore, and the
 * config plugin excludes them from Auto Backup.
 */
const options: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

export const secureStoreBackend: KeyValueBackend = {
  getItem: (key) => SecureStore.getItemAsync(key, options),
  setItem: (key, value) => SecureStore.setItemAsync(key, value, options),
  removeItem: (key) => SecureStore.deleteItemAsync(key, options),
};
