import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import type { Database } from './database.types';
import { supabaseConfigResult } from './env';
import { secureStoreBackend } from './secure-store-backend';
import { createChunkedStorage } from './secure-storage';

/** Key under which the session is stored (split into chunks) in secure storage. */
export const AUTH_STORAGE_KEY = 'supabase.auth.session';

/** Secure, chunked storage used for the Supabase session. */
export const authStorage = createChunkedStorage(secureStoreBackend);

export type AppSupabaseClient = SupabaseClient<Database>;

function createSupabaseClient(): AppSupabaseClient | null {
  if (!supabaseConfigResult.ok) return null;
  for (const warning of supabaseConfigResult.warnings) console.warn(`[config] ${warning}`);

  const { url, key } = supabaseConfigResult.config;
  return createClient<Database>(url, key, {
    auth: {
      storage: authStorage,
      storageKey: AUTH_STORAGE_KEY,
      autoRefreshToken: true,
      persistSession: true,
      // There is no URL to read a session from in a native app.
      detectSessionInUrl: false,
    },
  });
}

/**
 * The Supabase client, or `null` when the environment is not configured.
 * The root layout shows a setup screen instead of crashing in that case.
 */
export const supabase = createSupabaseClient();

export function requireSupabase(): AppSupabaseClient {
  if (!supabase) throw new Error('Supabase is not configured. See .env.example.');
  return supabase;
}

/**
 * Only refresh tokens while the app is in the foreground. This saves battery
 * and avoids refresh attempts the OS would suspend anyway.
 * https://supabase.com/docs/reference/javascript/auth-startautorefresh
 */
if (supabase && Platform.OS !== 'web') {
  // The 'change' event does not fire for the initial state, so start now.
  if (AppState.currentState === 'active') supabase.auth.startAutoRefresh();
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      supabase.auth.startAutoRefresh();
    } else {
      supabase.auth.stopAutoRefresh();
    }
  });
}
