import { ALICE, testUuid } from '@/test-utils/fake-remote';

import { MemoryStore } from '../memory-store';
import { TasksRepository } from '../tasks-repository';

function setup(now = () => new Date('2026-01-01T12:00:00.000Z')) {
  const store = new MemoryStore(ALICE);
  const repo = new TasksRepository({ store, createId: () => testUuid(), now });
  return { store, repo };
}

describe('TasksRepository', () => {
  it('creates tasks locally, owned by the signed-in account and queued for sync', async () => {
    const { store, repo } = setup();
    const task = await repo.create('  Buy   milk ');
    expect(task).toMatchObject({
      title: 'Buy milk',
      userId: ALICE,
      completed: false,
      deletedAt: null,
    });
    expect(await store.countDirtyTasks()).toBe(1);
  });

  it('rejects empty titles', async () => {
    const { repo } = setup();
    await expect(repo.create('   ')).rejects.toThrow(/needs a title/);
  });

  it('toggles and renames', async () => {
    const { repo } = setup();
    const task = await repo.create('Draft');
    expect((await repo.toggle(task.id)).completed).toBe(true);
    expect((await repo.update(task.id, { title: 'Final' })).title).toBe('Final');
  });

  it('soft-deletes so the deletion can sync', async () => {
    const { store, repo } = setup();
    const task = await repo.create('Temporary');
    await repo.remove(task.id);
    expect(await repo.list()).toEqual([]);
    expect((await store.getTask(task.id))?.deletedAt).not.toBeNull();
    await expect(repo.update(task.id, { title: 'Back?' })).rejects.toThrow(/not found/);
  });

  it('always moves updatedAt forward, even within the same millisecond', async () => {
    const { repo } = setup(() => new Date('2026-01-01T12:00:00.000Z'));
    const task = await repo.create('Fast');
    const first = await repo.toggle(task.id);
    const second = await repo.toggle(task.id);
    expect(first.updatedAt > task.updatedAt).toBe(true);
    expect(second.updatedAt > first.updatedAt).toBe(true);
  });

  it('notifies listeners with the source of each change', async () => {
    const { repo } = setup();
    const listener = jest.fn();
    const unsubscribe = repo.subscribe(listener);
    await repo.create('One');
    repo.notifyRemoteChange();
    unsubscribe();
    await repo.create('Two');
    expect(listener).toHaveBeenCalledTimes(2);
    expect(listener).toHaveBeenNthCalledWith(1, 'local');
    expect(listener).toHaveBeenNthCalledWith(2, 'remote');
  });
});
