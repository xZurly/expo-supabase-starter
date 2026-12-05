import type { KeyValueBackend } from './secure-storage';

/** The subset of a persisted Supabase session that the app relies on. */
export type PersistedSession = {
  access_token: string;
  refresh_token: string;
  expires_at?: number;
  user: { id: string; email?: string };
};

function isPersistedSession(value: unknown): value is PersistedSession {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<PersistedSession>;
  return (
    typeof candidate.access_token === 'string' &&
    typeof candidate.refresh_token === 'string' &&
    !!candidate.user &&
    typeof candidate.user === 'object' &&
    typeof candidate.user.id === 'string' &&
    candidate.user.id.length > 0
  );
}

/**
 * Reads the session Supabase persisted on this device, without contacting the
 * server. Used to keep a signed-in user working offline when their access
 * token has expired and cannot be refreshed until the network returns.
 */
export async function readPersistedSession(
  storage: KeyValueBackend,
  storageKey: string,
): Promise<PersistedSession | null> {
  const raw = await storage.getItem(storageKey);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    // Very old versions of supabase-js wrapped the session in `currentSession`.
    const session =
      parsed && typeof parsed === 'object' && 'currentSession' in parsed
        ? (parsed as { currentSession: unknown }).currentSession
        : parsed;
    return isPersistedSession(session) ? session : null;
  } catch {
    return null;
  }
}

/** True when an auth error was caused by a missing network rather than a rejected session. */
export function isNetworkAuthError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const { name, status, message } = error as { name?: string; status?: number; message?: string };
  if (name === 'AuthRetryableFetchError') return true;
  if (status === 0) return true;
  return /network request failed|failed to fetch|fetch failed|network error/i.test(message ?? '');
}
