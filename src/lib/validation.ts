export function normalizeEmail(input: string): string {
  return input.trim().toLowerCase();
}

/**
 * Deliberately simple: the server is the source of truth for deliverability.
 * This only catches obvious typos before we spend an email send.
 */
export function isValidEmail(input: string): boolean {
  const email = normalizeEmail(input);
  if (email.length < 6 || email.length > 254) return false;
  return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[a-z]{2,}$/i.test(email);
}

/** Keeps digits only and caps the length, so pasted codes like "123 456" work. */
export function sanitizeOtp(input: string, length: number): string {
  return input.replace(/\D/g, '').slice(0, length);
}

export function isCompleteOtp(input: string, length: number): boolean {
  return new RegExp(`^\\d{${length}}$`).test(input);
}

export const TASK_TITLE_MAX_LENGTH = 200;

export function normalizeTaskTitle(input: string): string {
  return input.replace(/\s+/g, ' ').trim().slice(0, TASK_TITLE_MAX_LENGTH);
}
