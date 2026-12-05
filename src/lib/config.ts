/**
 * Validates the public Supabase configuration that ships inside the app.
 *
 * This module is pure (no React Native imports) so it can be unit tested and
 * reused by scripts. The values themselves are read in `env.ts`.
 */

export type SupabaseConfig = {
  url: string;
  key: string;
};

export type ConfigResult =
  | { ok: true; config: SupabaseConfig; warnings: string[] }
  | { ok: false; problems: string[] };

export type RawSupabaseEnv = {
  url?: string;
  key?: string;
};

const SECRET_KEY_PREFIX = 'sb_secret_';

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Minimal base64 decoder, used when the runtime has no global `atob`. */
function decodeBase64(input: string): string {
  const atob = (globalThis as { atob?: (data: string) => string }).atob;
  if (typeof atob === 'function') return atob(input);
  let bits = 0;
  let buffer = 0;
  let output = '';
  for (const char of input.replace(/=+$/, '')) {
    const value = BASE64_ALPHABET.indexOf(char);
    if (value < 0) throw new Error('Invalid base64');
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      output += String.fromCharCode((buffer >> bits) & 0xff);
    }
  }
  return output;
}

/** Decodes the payload of a JWT without verifying it. Returns null when it is not a JWT. */
export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[1]) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const json = decodeBase64(padded);
    const value: unknown = JSON.parse(json);
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** True for keys that bypass Row Level Security and must never ship in a client app. */
export function isSecretKey(key: string): boolean {
  if (key.startsWith(SECRET_KEY_PREFIX)) return true;
  const payload = decodeJwtPayload(key);
  return payload?.role === 'service_role';
}

export function parseSupabaseConfig(env: RawSupabaseEnv): ConfigResult {
  const problems: string[] = [];
  const warnings: string[] = [];
  const url = env.url?.trim() ?? '';
  const key = env.key?.trim() ?? '';

  if (!url) {
    problems.push('EXPO_PUBLIC_SUPABASE_URL is not set.');
  } else {
    let parsed: URL | null = null;
    try {
      parsed = new URL(url);
    } catch {
      problems.push('EXPO_PUBLIC_SUPABASE_URL is not a valid URL.');
    }
    if (parsed && parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      problems.push(
        'EXPO_PUBLIC_SUPABASE_URL must start with https:// (or http:// for local development).',
      );
    }
    if (parsed && parsed.protocol === 'http:' && !isLocalHost(parsed.hostname)) {
      warnings.push(
        'EXPO_PUBLIC_SUPABASE_URL uses http:// for a non-local host. Use https:// in production.',
      );
    }
  }

  if (!key) {
    problems.push('EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY is not set.');
  } else if (isSecretKey(key)) {
    problems.push(
      'The configured Supabase key is a secret (service role) key. It bypasses Row Level Security and must never be shipped in an app. Use the publishable key instead.',
    );
  }

  if (problems.length > 0) return { ok: false, problems };
  return { ok: true, config: { url: url.replace(/\/+$/, ''), key }, warnings };
}

function isLocalHost(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '10.0.2.2' ||
    /^192\.168\.\d{1,3}\.\d{1,3}$/.test(hostname) ||
    /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname) ||
    /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(hostname) ||
    hostname.endsWith('.local')
  );
}
