/**
 * Helpers that derive per-account names for local resources.
 *
 * Every piece of user data stored on the device is namespaced by the Supabase
 * user id, so signing in with a different account can never surface another
 * account's cached rows, even if the previous user did not sign out cleanly.
 */

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function assertValidUserId(userId: string): string {
  if (!UUID_PATTERN.test(userId)) {
    throw new Error('Expected a Supabase user id (UUID).');
  }
  return userId.toLowerCase();
}

/** SQLite file name for an account, e.g. `user-3f1c...e9.db`. */
export function databaseNameForUser(userId: string): string {
  return `user-${assertValidUserId(userId)}.db`;
}

/** Key prefix for per-account key-value data (used by the web store). */
export function storageKeyForUser(userId: string, name: string): string {
  return `expo-supabase-starter.user.${assertValidUserId(userId)}.${name}`;
}
