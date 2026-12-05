import { parseSupabaseConfig } from './config';

/**
 * Expo inlines `process.env.EXPO_PUBLIC_*` at build time, but only when each
 * variable is referenced statically like this. Do not destructure process.env.
 */
export const supabaseConfigResult = parseSupabaseConfig({
  url: process.env.EXPO_PUBLIC_SUPABASE_URL,
  key:
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    // Older Supabase projects call this the "anon" key. It works the same way.
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
});

/** Number of digits in the email code. Must match "Email OTP Length" in Supabase Auth settings. */
export const otpLength = clampOtpLength(process.env.EXPO_PUBLIC_OTP_LENGTH);

export function clampOtpLength(value: string | undefined): number {
  const parsed = Number.parseInt(value ?? '', 10);
  if (!Number.isFinite(parsed)) return 6;
  return Math.min(10, Math.max(6, parsed));
}
