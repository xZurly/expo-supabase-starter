import { fromRow, normalizeTimestamp, toInsert } from '../remote-tasks';

describe('normalizeTimestamp', () => {
  it.each([
    ['2026-01-02T03:04:05.123456+00:00', '2026-01-02T03:04:05.123Z'],
    ['2026-01-02 03:04:05.1+00', '2026-01-02T03:04:05.100Z'],
    ['2026-01-02T03:04:05Z', '2026-01-02T03:04:05.000Z'],
    ['2026-01-02T05:04:05.5+02:00', '2026-01-02T03:04:05.500Z'],
    ['2026-01-02T03:04:05.123Z', '2026-01-02T03:04:05.123Z'],
  ])('normalises %p', (input, expected) => {
    expect(normalizeTimestamp(input)).toBe(expected);
  });

  it('leaves unrecognised values untouched', () => {
    expect(normalizeTimestamp('yesterday')).toBe('yesterday');
  });

  it('produces strings that sort chronologically', () => {
    const values = [
      '2026-01-02 03:04:05.9+00',
      '2026-01-02T03:04:06+00:00',
      '2026-01-02T03:04:05.10Z',
    ].map(normalizeTimestamp);
    expect([...values].sort()).toEqual([values[2], values[0], values[1]]);
  });
});

describe('row mapping', () => {
  const row = {
    id: '00000000-0000-4000-8000-000000000001',
    user_id: '11111111-1111-4111-8111-111111111111',
    title: 'Mapped',
    completed: true,
    created_at: '2026-01-01T00:00:00+00:00',
    updated_at: '2026-01-01T00:00:01.234567+00:00',
    deleted_at: null,
  };

  it('maps database rows to tasks', () => {
    expect(fromRow(row)).toEqual({
      id: row.id,
      userId: row.user_id,
      title: 'Mapped',
      completed: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:01.234Z',
      deletedAt: null,
    });
  });

  it('never sends updated_at: the server owns it', () => {
    const insert = toInsert(fromRow(row));
    expect(insert).not.toHaveProperty('updated_at');
    expect(insert.user_id).toBe(row.user_id);
  });
});
