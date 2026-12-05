import { isNetworkAuthError } from './session';

type AuthLikeError = { code?: string; status?: number; message?: string; name?: string };

/** Turns Supabase Auth errors into short, user-facing sentences. */
export function describeAuthError(error: unknown): string {
  if (!error) return 'Something went wrong. Please try again.';
  if (isNetworkAuthError(error)) {
    return 'You appear to be offline. Check your connection and try again.';
  }

  const { code, status, message = '' } = error as AuthLikeError;

  if (
    code === 'otp_expired' ||
    /token has expired|invalid.*(token|otp)|otp.*(expired|invalid)/i.test(message)
  ) {
    return 'That code is incorrect or has expired. Request a new code and try again.';
  }
  if (
    code === 'over_email_send_rate_limit' ||
    code === 'over_request_rate_limit' ||
    status === 429
  ) {
    return 'Too many attempts. Please wait a minute before trying again.';
  }
  if (
    code === 'signup_disabled' ||
    code === 'otp_disabled' ||
    /signups not allowed/i.test(message)
  ) {
    return 'New sign-ups are currently disabled for this app.';
  }
  if (code === 'email_address_invalid' || /invalid.*email|email.*invalid/i.test(message)) {
    return 'Please enter a valid email address.';
  }
  return message || 'Something went wrong. Please try again.';
}
