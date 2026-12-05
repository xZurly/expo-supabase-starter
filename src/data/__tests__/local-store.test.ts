import { createNodeSqliteDatabase, loadNodeSqlite } from '@/test-utils/node-sqlite';

import { MemoryStore } from '../memory-store';
import { MIGRATIONS, SQLiteStore } from '../sqlite-store';
import { databaseNameForUser } from '../user-scope';
import { describeLocalStoreContract } from '@/test-utils/local-store-contract';

describeLocalStoreContract('MemoryStore', async (userId) => new MemoryStore(userId));

const nodeSqlite = loadNodeSqlite();

if (nodeSqlite) {
  // One in-memory database per account, like one file per account on device.
  describeLocalStoreContract('SQLiteStore', (userId) =>
    SQLiteStore.open(createNodeSqliteDatabase(nodeSqlite), userId),
  );

  describe('SQLite migrations', () => {
    it('records the schema version and is safe to run twice', async () => {
      const db = createNodeSqliteDatabase(nodeSqlite);
      await SQLiteStore.open(db, '11111111-1111-4111-8111-111111111111');
      await SQLiteStore.open(db, '11111111-1111-4111-8111-111111111111');
      const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version', []);
      expect(row?.user_version).toBe(MIGRATIONS.length);
    });
  });
} else {
  it.skip('SQLiteStore contract (needs Node 22.13+ for node:sqlite)', () => undefined);
}

describe('MemoryStore persistence (web)', () => {
  it('restores from a snapshot and reports changes', async () => {
    const userId = '11111111-1111-4111-8111-111111111111';
    let saved: ReturnType<MemoryStore['snapshot']> | null = null;
    const first = new MemoryStore(userId, null, (snapshot) => {
      saved = snapshot;
    });
    await first.saveLocalChange({
      id: '00000000-0000-4000-8000-000000000001',
      userId,
      title: 'Persist me',
      completed: false,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      deletedAt: null,
    });
    const second = new MemoryStore(userId, saved);
    expect((await second.listTasks()).map((task) => task.title)).toEqual(['Persist me']);
  });

  it('drops rows from another account found in a snapshot', async () => {
    const store = new MemoryStore('11111111-1111-4111-8111-111111111111', {
      tasks: [
        {
          id: '00000000-0000-4000-8000-000000000002',
          userId: '22222222-2222-4222-8222-222222222222',
          title: 'Not yours',
          completed: false,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          deletedAt: null,
          dirty: false,
        },
      ],
      meta: {},
    });
    expect(await store.listTasks()).toEqual([]);
  });

  it('cannot be used after closing', async () => {
    const store = new MemoryStore('11111111-1111-4111-8111-111111111111');
    await store.close();
    await expect(store.listTasks()).rejects.toThrow(/closed/);
  });
});

describe('per-account database names', () => {
  it('gives each account its own SQLite file', () => {
    const alice = databaseNameForUser('11111111-1111-4111-8111-111111111111');
    const bob = databaseNameForUser('22222222-2222-4222-8222-222222222222');
    expect(alice).not.toBe(bob);
    expect(alice).toBe('user-11111111-1111-4111-8111-111111111111.db');
  });
});
