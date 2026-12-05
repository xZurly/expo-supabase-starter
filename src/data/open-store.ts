import * as SQLite from 'expo-sqlite';

import { SQLiteStore } from './sqlite-store';
import type { LocalStore } from './types';
import { databaseNameForUser } from './user-scope';

/** Opens (and migrates) the SQLite database that belongs to one account. */
export async function openLocalStore(userId: string): Promise<LocalStore> {
  const db = await SQLite.openDatabaseAsync(databaseNameForUser(userId));
  return SQLiteStore.open(db, userId);
}

/** Permanently removes an account's local database from this device. */
export async function deleteLocalStore(userId: string): Promise<void> {
  try {
    await SQLite.deleteDatabaseAsync(databaseNameForUser(userId));
  } catch (error) {
    // The database may never have been created on this device.
    if (!/not found|does not exist|no such file/i.test(String(error))) throw error;
  }
}
