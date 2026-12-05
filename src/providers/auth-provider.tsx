import type { Session } from '@supabase/supabase-js';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';

import { readPersistedSession, isNetworkAuthError, type PersistedSession } from '@/lib/session';
import { AUTH_STORAGE_KEY, authStorage, supabase, type AppSupabaseClient } from '@/lib/supabase';
import { normalizeEmail } from '@/lib/validation';

export type AuthUser = { id: string; email: string | null };

export type AuthStatus = 'loading' | 'signedOut' | 'signedIn';

type AuthState = {
  status: AuthStatus;
  user: AuthUser | null;
  /**
   * True when the user is signed in from a session saved on this device whose
   * access token could not be refreshed because the device is offline. Local
   * data stays available; syncing resumes once the token refreshes.
   */
  isOfflineSession: boolean;
};

type AuthContextValue = AuthState & {
  sendCode: (email: string) => Promise<void>;
  verifyCode: (email: string, code: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const SIGNED_OUT: AuthState = { status: 'signedOut', user: null, isOfflineSession: false };

function stateFromSession(
  session: Session | PersistedSession,
  isOfflineSession = false,
): AuthState {
  return {
    status: 'signedIn',
    user: { id: session.user.id, email: session.user.email ?? null },
    isOfflineSession,
  };
}

const AuthContext = createContext<AuthContextValue | null>(null);

type AuthProviderProps = PropsWithChildren<{ client?: AppSupabaseClient | null }>;

export function AuthProvider({ children, client = supabase }: AuthProviderProps) {
  const [state, setState] = useState<AuthState>(
    client ? { status: 'loading', user: null, isOfflineSession: false } : SIGNED_OUT,
  );

  useEffect(() => {
    if (!client) return;
    let active = true;

    async function restore(auth: AppSupabaseClient['auth']) {
      const { data, error } = await auth.getSession();
      if (!active) return;
      if (data.session) {
        setState(stateFromSession(data.session));
        return;
      }
      if (error && isNetworkAuthError(error)) {
        // Offline with an expired access token: keep the user in, locally.
        const persisted = await readPersistedSession(authStorage, AUTH_STORAGE_KEY);
        if (!active) return;
        setState(persisted ? stateFromSession(persisted, true) : SIGNED_OUT);
        return;
      }
      setState(SIGNED_OUT);
    }

    restore(client.auth).catch(() => {
      if (active) setState(SIGNED_OUT);
    });

    // Keep this callback synchronous: awaiting Supabase calls inside it can deadlock.
    const { data } = client.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'SIGNED_OUT') setState(SIGNED_OUT);
      else if (session) setState(stateFromSession(session));
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [client]);

  const sendCode = useCallback(
    async (email: string) => {
      if (!client) throw new Error('Supabase is not configured.');
      const { error } = await client.auth.signInWithOtp({
        email: normalizeEmail(email),
        // Creates the account on first sign-in. Set to false for invite-only apps.
        options: { shouldCreateUser: true },
      });
      if (error) throw error;
    },
    [client],
  );

  const verifyCode = useCallback(
    async (email: string, code: string) => {
      if (!client) throw new Error('Supabase is not configured.');
      const { data, error } = await client.auth.verifyOtp({
        email: normalizeEmail(email),
        token: code,
        type: 'email',
      });
      if (error) throw error;
      if (data.session) setState(stateFromSession(data.session));
    },
    [client],
  );

  const signOut = useCallback(async () => {
    if (client) {
      // `local` signs out this device only. Use `global` to end every session.
      const { error } = await client.auth.signOut({ scope: 'local' });
      if (error) {
        // Usually offline. The server session expires on its own; make sure
        // nothing that could restore it stays on the device.
        await authStorage.removeItem(AUTH_STORAGE_KEY);
      }
    }
    setState(SIGNED_OUT);
  }, [client]);

  const value = useMemo(
    () => ({ ...state, sendCode, verifyCode, signOut }),
    [state, sendCode, verifyCode, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>.');
  return context;
}
