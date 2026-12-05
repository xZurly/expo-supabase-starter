import { decodeJwtPayload, isSecretKey, parseSupabaseConfig } from '../config';
import { clampOtpLength } from '../env';

function fakeJwt(payload: object): string {
  const encode = (value: object) =>
    btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.signature`;
}

describe('parseSupabaseConfig', () => {
  it('accepts a hosted project URL and publishable key', () => {
    const result = parseSupabaseConfig({
      url: 'https://abcdefghijklmnop.supabase.co/',
      key: 'sb_publishable_example',
    });
    expect(result).toEqual({
      ok: true,
      config: { url: 'https://abcdefghijklmnop.supabase.co', key: 'sb_publishable_example' },
      warnings: [],
    });
  });

  it('accepts a legacy anon JWT', () => {
    const result = parseSupabaseConfig({
      url: 'http://127.0.0.1:54321',
      key: fakeJwt({ role: 'anon' }),
    });
    expect(result.ok).toBe(true);
  });

  it('reports missing values', () => {
    const result = parseSupabaseConfig({});
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.problems).toHaveLength(2);
  });

  it('rejects malformed URLs', () => {
    const result = parseSupabaseConfig({ url: 'not a url', key: 'sb_publishable_x' });
    expect(result.ok).toBe(false);
  });

  it('refuses secret keys that would bypass Row Level Security', () => {
    expect(parseSupabaseConfig({ url: 'https://x.supabase.co', key: 'sb_secret_abc' }).ok).toBe(
      false,
    );
    expect(
      parseSupabaseConfig({ url: 'https://x.supabase.co', key: fakeJwt({ role: 'service_role' }) })
        .ok,
    ).toBe(false);
  });

  it('warns about plain http for remote hosts but not for local development', () => {
    const remote = parseSupabaseConfig({ url: 'http://example.com', key: 'sb_publishable_x' });
    const local = parseSupabaseConfig({
      url: 'http://192.168.1.20:54321',
      key: 'sb_publishable_x',
    });
    expect(remote.ok && remote.warnings.length).toBe(1);
    expect(local.ok && local.warnings.length).toBe(0);
  });
});

describe('isSecretKey / decodeJwtPayload', () => {
  it('decodes JWT payloads and ignores other strings', () => {
    expect(decodeJwtPayload(fakeJwt({ role: 'anon' }))).toEqual({ role: 'anon' });
    expect(decodeJwtPayload('sb_publishable_x')).toBeNull();
    expect(isSecretKey('sb_publishable_x')).toBe(false);
  });
});

describe('clampOtpLength', () => {
  it('defaults to 6 and stays within the 6 to 10 digits Supabase supports', () => {
    expect(clampOtpLength(undefined)).toBe(6);
    expect(clampOtpLength('8')).toBe(8);
    expect(clampOtpLength('3')).toBe(6);
    expect(clampOtpLength('42')).toBe(10);
    expect(clampOtpLength('abc')).toBe(6);
  });
});
