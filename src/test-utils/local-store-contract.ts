import { ALICE, BOB, makeTask, testUuid } from '@/test-utils/fake-remote';

import type { LocalStore } from '@/data/types';

/**
 * Behaviour every LocalStore implementation must provide. Run against each
 * implementation so the in-memory (web/test) and SQLite (native) stores can
 * never drift apart.
 */
export function describeLocalStoreContract(
  name: string,
  openStore: (userId: string) => Promise<LocalStore>,
) {
  describe(`${name} (LocalStore contract)`, () => {
    let store: LocalStore;

    beforeEach(async () => {
      store = await openStore(ALICE);
    });

    afterEach(async () => {
      await store.close();
    });

    it('starts empty', async () => {
      expect(await store.listTasks()).toEqual([]);
      expect(await store.countDirtyTasks()).toBe(0);
      expect(await store.getMeta('anything')).toBeNull();
    });

    it('saves local changes as dirty and lists them newest first', async () => {
      const older = makeTask({ title: 'Older', createdAt: '2026-01-01T00:00:00.000Z' });
      const newer = makeTask({ title: 'Newer', createdAt: '2026-01-02T00:00:00.000Z' });
      await store.saveLocalChange(older);
      await store.saveLocalChange(newer);

      expect((await store.listTasks()).map((task) => task.title)).toEqual(['Newer', 'Older']);
      expect(await store.countDirtyTasks()).toBe(2);
      expect((await store.getTask(older.id))?.dirty).toBe(true);
    });

    it('round-trips every field', async () => {
      const task = makeTask({ completed: true, title: 'Zoë’s task 😀' });
      await store.saveLocalChange(task);
      const { dirty: _dirty, ...stored } = (await store.getTask(task.id))!;
      expect(stored).toEqual(task);
    });

    it('hides soft-deleted tasks from the list but keeps them for sync', async () => {
      const task = makeTask({ deletedAt: '2026-01-03T00:00:00.000Z' });
      await store.saveLocalChange(task);
      expect(await store.listTasks()).toEqual([]);
      expect((await store.getDirtyTasks()).map((t) => t.id)).toEqual([task.id]);
    });

    it('returns dirty tasks oldest change first', async () => {
      const a = makeTask({ updatedAt: '2026-01-02T00:00:00.000Z' });
      const b = makeTask({ updatedAt: '2026-01-01T00:00:00.000Z' });
      await store.saveLocalChange(a);
      await store.saveLocalChange(b);
      expect((await store.getDirtyTasks()).map((t) => t.id)).toEqual([b.id, a.id]);
    });

    it('marks a pushed task as synced and adopts the server timestamp', async () => {
      const task = makeTask();
      await store.saveLocalChange(task);
      await store.markSynced(task.id, task.updatedAt, '2026-02-01T00:00:00.000Z');
      const stored = await store.getTask(task.id);
      expect(stored?.dirty).toBe(false);
      expect(stored?.updatedAt).toBe('2026-02-01T00:00:00.000Z');
    });

    it('keeps a task dirty if it changed again while being pushed', async () => {
      const task = makeTask();
      await store.saveLocalChange(task);
      const edited = { ...task, title: 'Edited', updatedAt: '2026-01-01T00:00:00.500Z' };
      await store.saveLocalChange(edited);
      await store.markSynced(task.id, task.updatedAt, '2026-02-01T00:00:00.000Z');
      const stored = await store.getTask(task.id);
      expect(stored?.dirty).toBe(true);
      expect(stored?.title).toBe('Edited');
    });

    it('drops a tombstone once the server has it', async () => {
      const task = makeTask({ deletedAt: '2026-01-03T00:00:00.000Z' });
      await store.saveLocalChange(task);
      await store.markSynced(task.id, task.updatedAt, '2026-02-01T00:00:00.000Z');
      expect(await store.getTask(task.id)).toBeNull();
    });

    it('applies remote changes but never overwrites unpushed local edits', async () => {
      const local = makeTask({ title: 'Local edit' });
      await store.saveLocalChange(local);
      const remoteNew = makeTask({ title: 'From another device' });

      const applied = await store.applyRemoteChanges([
        { ...local, title: 'Stale server copy', updatedAt: '2026-03-01T00:00:00.000Z' },
        remoteNew,
      ]);

      expect(applied).toBe(1);
      expect((await store.getTask(local.id))?.title).toBe('Local edit');
      expect((await store.getTask(remoteNew.id))?.dirty).toBe(false);
    });

    it('removes tasks deleted on the server', async () => {
      const task = makeTask();
      await store.applyRemoteChanges([task]);
      await store.applyRemoteChanges([{ ...task, deletedAt: '2026-01-05T00:00:00.000Z' }]);
      expect(await store.getTask(task.id)).toBeNull();
    });

    it('ignores rows that belong to another account', async () => {
      const foreign = makeTask({ userId: BOB });
      expect(await store.applyRemoteChanges([foreign])).toBe(0);
      expect(await store.listTasks()).toEqual([]);
    });

    it('refuses to save a local change for another account', async () => {
      await expect(store.saveLocalChange(makeTask({ userId: BOB }))).rejects.toThrow(
        /different account/,
      );
    });

    it('stores metadata', async () => {
      await store.setMeta('cursor', 'one');
      await store.setMeta('cursor', 'two');
      expect(await store.getMeta('cursor')).toBe('two');
    });

    it('keeps accounts isolated from each other', async () => {
      await store.saveLocalChange(makeTask({ id: testUuid(9001), title: 'Alice only' }));
      const bobStore = await openStore(BOB);
      try {
        expect(await bobStore.listTasks()).toEqual([]);
        expect(await bobStore.countDirtyTasks()).toBe(0);
      } finally {
        await bobStore.close();
      }
    });
  });
}
