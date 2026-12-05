import { describeAuthError } from '../auth-errors';
import { createMemoryBackend } from '../secure-storage';
import { isNetworkAuthError, readPersistedSession } from '../session';

const session = {
  access_token: 'access',
  refresh_token: 'refresh',
  expires_at: 1,
  user: { id: '11111111-1111-4111-8111-111111111111', email: 'a@example.com' },
};

describe('readPersistedSession', () => {
  it('reads a session saved by supabase-js', async () => {
    const storage = createMemoryBackend({ key: JSON.stringify(session) });
    expect(await readPersistedSession(storage, 'key')).toEqual(session);
  });

  it('supports the legacy { currentSession } wrapper', async () => {
    const storage = createMemoryBackend({ key: JSON.stringify({ currentSession: session }) });
    expect(await readPersistedSession(storage, 'key')).toEqual(session);
  });

  it.each([
    ['missing', undefined],
    ['invalid JSON', '{not json'],
    ['no user', JSON.stringify({ access_token: 'a', refresh_token: 'b' })],
    ['no refresh token', JSON.stringify({ access_token: 'a', user: { id: 'x' } })],
  ])('returns null when the value is %s', async (_label, value) => {
    const storage = createMemoryBackend(value === undefined ? {} : { key: value });
    expect(await readPersistedSession(storage, 'key')).toBeNull();
  });
});

describe('isNetworkAuthError', () => {
  it('recognises network failures', () => {
    expect(isNetworkAuthError({ name: 'AuthRetryableFetchError', status: 0 })).toBe(true);
    expect(isNetworkAuthError(new TypeError('Network request failed'))).toBe(true);
    expect(isNetworkAuthError({ message: 'TypeError: Failed to fetch' })).toBe(true);
  });

  it('does not treat rejected credentials as network failures', () => {
    expect(
      isNetworkAuthError({ name: 'AuthApiError', status: 400, message: 'Invalid token' }),
    ).toBe(false);
    expect(isNetworkAuthError(null)).toBe(false);
  });
});

describe('describeAuthError', () => {
  it('maps common Supabase Auth errors to friendly messages', () => {
    expect(
      describeAuthError({ code: 'otp_expired', message: 'Token has expired or is invalid' }),
    ).toMatch(/incorrect or has expired/);
    expect(describeAuthError({ status: 429, message: 'rate limit' })).toMatch(/Too many attempts/);
    expect(describeAuthError({ code: 'signup_disabled' })).toMatch(/disabled/);
    expect(describeAuthError(new TypeError('Network request failed'))).toMatch(/offline/);
  });

  it('falls back to the original message', () => {
    expect(describeAuthError({ message: 'Something specific' })).toBe('Something specific');
    expect(describeAuthError(undefined)).toMatch(/Something went wrong/);
  });
});
