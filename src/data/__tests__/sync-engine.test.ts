import { ALICE, BOB, FakeRemote, makeTask, testUuid } from '@/test-utils/fake-remote';

import { MemoryStore } from '../memory-store';
import { LAST_PULLED_AT_KEY, SyncEngine } from '../sync-engine';
import { TasksRepository } from '../tasks-repository';
import type { RemoteTasks } from '../types';

function setup({ pageSize = 500 } = {}) {
  const remote = new FakeRemote(ALICE);
  const store = new MemoryStore(ALICE);
  const engine = new SyncEngine({ store, remote, pageSize });
  const repo = new TasksRepository({ store, createId: () => testUuid() });
  return { remote, store, engine, repo };
}

describe('SyncEngine', () => {
  it('pushes local changes and marks them synced with the server timestamp', async () => {
    const { remote, store, engine, repo } = setup();
    const task = await repo.create('Write tests');

    const result = await engine.sync();

    expect(result.pushed).toBe(1);
    expect(remote.rows.get(task.id)?.title).toBe('Write tests');
    const local = await store.getTask(task.id);
    expect(local?.dirty).toBe(false);
    expect(local?.updatedAt).toBe(remote.rows.get(task.id)?.updatedAt);
  });

  it('pulls changes made on other devices', async () => {
    const { remote, store, engine } = setup();
    const seeded = remote.seed(makeTask({ title: 'From the web app' }));

    const result = await engine.sync();

    expect(result.pulled).toBe(1);
    expect((await store.getTask(seeded.id))?.title).toBe('From the web app');
  });

  it('pulls incrementally from the last cursor, with a small overlap', async () => {
    const { remote, store, engine } = setup();
    remote.seed(makeTask());
    await engine.sync();
    const cursor = await store.getMeta(LAST_PULLED_AT_KEY);
    expect(cursor).not.toBeNull();

    remote.fetchCalls = [];
    await engine.sync();

    const since = remote.fetchCalls[0]?.since;
    expect(since).not.toBeNull();
    expect(Date.parse(cursor!) - Date.parse(since!)).toBe(5_000);
  });

  it('pages through large pulls', async () => {
    const { remote, store, engine } = setup({ pageSize: 50 });
    for (let index = 0; index < 120; index += 1) remote.seed(makeTask({ title: `Task ${index}` }));

    const result = await engine.sync();

    expect(result.pulled).toBe(120);
    expect(await store.listTasks()).toHaveLength(120);
    expect(remote.fetchCalls.length).toBeGreaterThanOrEqual(3);
  });

  it('does not overwrite a local edit with an older server copy', async () => {
    const { remote, store, engine, repo } = setup();
    const task = await repo.create('Original');
    await engine.sync();

    // Another device renames it on the server...
    remote.seed({ ...(await store.getTask(task.id))!, title: 'Renamed elsewhere' });
    // ...while this device edits it offline.
    remote.offline = true;
    await repo.update(task.id, { title: 'Renamed here' });
    await expect(engine.sync()).rejects.toThrow(/Network request failed/);
    expect((await store.getTask(task.id))?.title).toBe('Renamed here');

    // Back online: the local edit is pushed and wins (last write to reach the server).
    remote.offline = false;
    await engine.sync();
    expect(remote.rows.get(task.id)?.title).toBe('Renamed here');
    expect((await store.getTask(task.id))?.title).toBe('Renamed here');
  });

  it('keeps an edit made while a push is in flight', async () => {
    const { remote, store, engine, repo } = setup();
    const task = await repo.create('First');
    remote.beforeUpsert = async () => {
      remote.beforeUpsert = undefined;
      await repo.update(task.id, { title: 'Second' });
    };

    await engine.sync();

    // The edit made mid-push is still dirty, so the next sync sends it.
    expect((await store.getTask(task.id))?.title).toBe('Second');
    await engine.sync();
    expect(remote.rows.get(task.id)?.title).toBe('Second');
    expect(await store.countDirtyTasks()).toBe(0);
  });

  it('syncs deletions in both directions', async () => {
    const { remote, store, engine, repo } = setup();
    const mine = await repo.create('Delete me');
    await engine.sync();
    await repo.remove(mine.id);
    await engine.sync();
    expect(remote.rows.get(mine.id)?.deletedAt).not.toBeNull();
    expect(await store.getTask(mine.id)).toBeNull();

    const theirs = remote.seed(makeTask({ title: 'Deleted elsewhere' }));
    await engine.sync();
    expect(await store.getTask(theirs.id)).not.toBeNull();
    remote.seed({ ...theirs, deletedAt: '2026-06-01T00:00:00.000Z' });
    await engine.sync();
    expect(await store.getTask(theirs.id)).toBeNull();
  });

  it('keeps changes queued while offline and sends them later', async () => {
    const { remote, store, engine, repo } = setup();
    remote.offline = true;
    await repo.create('Offline 1');
    await repo.create('Offline 2');
    await expect(engine.sync()).rejects.toThrow();
    expect(await store.countDirtyTasks()).toBe(2);

    remote.offline = false;
    const result = await engine.sync();
    expect(result.pushed).toBe(2);
    expect(await store.countDirtyTasks()).toBe(0);
  });

  it('is single-flight: concurrent calls share one run plus one follow-up', async () => {
    const { remote, engine, repo } = setup();
    await repo.create('Task');
    const results = await Promise.all([engine.sync(), engine.sync(), engine.sync()]);
    expect(results[0]).toBe(results[1]);
    expect(results[1]).toBe(results[2]);
    expect(remote.upsertCalls).toBe(1);
    expect(engine.isRunning).toBe(false);
  });

  it('converges two devices signed in to the same account', async () => {
    const remote = new FakeRemote(ALICE);
    const phone = new MemoryStore(ALICE);
    const tablet = new MemoryStore(ALICE);
    const phoneRepo = new TasksRepository({ store: phone, createId: () => testUuid() });
    const tabletRepo = new TasksRepository({ store: tablet, createId: () => testUuid() });
    const phoneSync = new SyncEngine({ store: phone, remote });
    const tabletSync = new SyncEngine({ store: tablet, remote });

    const shared = await phoneRepo.create('Shared');
    await phoneSync.sync();
    await tabletSync.sync();
    await tabletRepo.toggle(shared.id);
    await tabletRepo.create('Tablet only');
    await tabletSync.sync();
    await phoneSync.sync();

    const summarise = async (store: MemoryStore) =>
      (await store.listTasks()).map(({ title, completed }) => ({ title, completed }));
    expect(await summarise(phone)).toEqual(await summarise(tablet));
    expect(await summarise(phone)).toEqual(
      expect.arrayContaining([{ title: 'Shared', completed: true }]),
    );
  });

  it("never pulls another account's rows into the local store", async () => {
    // A misconfigured backend (for example with RLS disabled) returns someone else's row.
    const leaky: RemoteTasks = {
      upsert: async () => [],
      fetchChangedSince: async () => [
        makeTask({ userId: BOB, updatedAt: '2026-01-01T00:00:00.001Z' }),
      ],
    };
    const store = new MemoryStore(ALICE);
    await new SyncEngine({ store, remote: leaky }).sync();
    expect(await store.listTasks()).toEqual([]);
  });
});
