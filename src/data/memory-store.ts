import type { LocalStore, LocalTask, Task } from './types';
import { assertValidUserId } from './user-scope';

type Snapshot = { tasks: LocalTask[]; meta: Record<string, string> };

function byNewestFirst(a: Task, b: Task) {
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1;
  return a.id < b.id ? 1 : -1;
}

/**
 * A LocalStore kept in memory. Used directly in tests, and with a persistence
 * callback as the web implementation (see open-store.web.ts).
 */
export class MemoryStore implements LocalStore {
  readonly userId: string;
  private tasks = new Map<string, LocalTask>();
  private meta = new Map<string, string>();
  private closed = false;

  constructor(
    userId: string,
    snapshot?: Snapshot | null,
    private readonly onChange?: (snapshot: Snapshot) => void,
  ) {
    this.userId = assertValidUserId(userId);
    for (const task of snapshot?.tasks ?? []) {
      if (task.userId === this.userId) this.tasks.set(task.id, { ...task });
    }
    for (const [key, value] of Object.entries(snapshot?.meta ?? {})) this.meta.set(key, value);
  }

  snapshot(): Snapshot {
    return { tasks: [...this.tasks.values()], meta: Object.fromEntries(this.meta) };
  }

  private assertOpen() {
    if (this.closed) throw new Error('Local store is closed.');
  }

  private changed() {
    this.onChange?.(this.snapshot());
  }

  async listTasks(): Promise<Task[]> {
    this.assertOpen();
    return [...this.tasks.values()]
      .filter((task) => task.deletedAt == null)
      .map(({ dirty: _dirty, ...task }) => task)
      .sort(byNewestFirst);
  }

  async getTask(id: string): Promise<LocalTask | null> {
    this.assertOpen();
    const task = this.tasks.get(id);
    return task ? { ...task } : null;
  }

  async saveLocalChange(task: Task): Promise<void> {
    this.assertOpen();
    if (task.userId !== this.userId) throw new Error('Task belongs to a different account.');
    this.tasks.set(task.id, { ...task, dirty: true });
    this.changed();
  }

  async getDirtyTasks(): Promise<Task[]> {
    this.assertOpen();
    return [...this.tasks.values()]
      .filter((task) => task.dirty)
      .sort((a, b) => (a.updatedAt < b.updatedAt ? -1 : a.updatedAt > b.updatedAt ? 1 : 0))
      .map(({ dirty: _dirty, ...task }) => task);
  }

  async countDirtyTasks(): Promise<number> {
    this.assertOpen();
    let count = 0;
    for (const task of this.tasks.values()) if (task.dirty) count += 1;
    return count;
  }

  async markSynced(id: string, pushedUpdatedAt: string, serverUpdatedAt: string): Promise<void> {
    this.assertOpen();
    const task = this.tasks.get(id);
    if (!task || !task.dirty || task.updatedAt !== pushedUpdatedAt) return;
    if (task.deletedAt != null) {
      // The server has the tombstone now, so the local copy can go.
      this.tasks.delete(id);
    } else {
      this.tasks.set(id, { ...task, updatedAt: serverUpdatedAt, dirty: false });
    }
    this.changed();
  }

  async applyRemoteChanges(remote: Task[]): Promise<number> {
    this.assertOpen();
    let applied = 0;
    for (const task of remote) {
      if (task.userId !== this.userId) continue;
      const existing = this.tasks.get(task.id);
      if (existing?.dirty) continue;
      if (task.deletedAt != null) {
        if (existing) {
          this.tasks.delete(task.id);
          applied += 1;
        }
        continue;
      }
      this.tasks.set(task.id, { ...task, dirty: false });
      applied += 1;
    }
    if (applied > 0) this.changed();
    return applied;
  }

  async getMeta(key: string): Promise<string | null> {
    this.assertOpen();
    return this.meta.get(key) ?? null;
  }

  async setMeta(key: string, value: string): Promise<void> {
    this.assertOpen();
    this.meta.set(key, value);
    this.changed();
  }

  async close(): Promise<void> {
    this.closed = true;
  }
}
