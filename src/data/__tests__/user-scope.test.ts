import { assertValidUserId, databaseNameForUser, storageKeyForUser } from '../user-scope';

describe('user scope', () => {
  const id = '3F1C2A44-5B6D-4E7F-8A9B-0C1D2E3F4A5B';

  it('normalises user ids to lowercase', () => {
    expect(assertValidUserId(id)).toBe(id.toLowerCase());
    expect(databaseNameForUser(id)).toBe(`user-${id.toLowerCase()}.db`);
  });

  it('namespaces key-value data per account', () => {
    expect(storageKeyForUser(id, 'store')).toBe(
      `expo-supabase-starter.user.${id.toLowerCase()}.store`,
    );
  });

  it.each(['', 'not-a-uuid', '../../etc/passwd', `${id}/../other`, 'x'.repeat(36)])(
    'rejects %p so it can never be used to build a path',
    (bad) => {
      expect(() => databaseNameForUser(bad)).toThrow(/UUID/);
    },
  );
});
