import { normalizeTaskTitle } from '@/lib/validation';

import type { LocalStore, Task } from './types';

export type RepositoryDeps = {
  store: LocalStore;
  /** Generates a UUID v4. Client-side ids let rows be created offline. */
  createId: () => string;
  now?: () => Date;
};

/** `local`: changed on this device. `remote`: changed by a sync pull. */
export type ChangeSource = 'local' | 'remote';

type Listener = (source: ChangeSource) => void;

/**
 * The single place the UI goes through to read and change tasks. Every write
 * lands in the local store first (offline-first), then listeners are notified
 * so the UI and the sync scheduler can react.
 */
export class TasksRepository {
  private readonly store: LocalStore;
  private readonly createId: () => string;
  private readonly now: () => Date;
  private readonly listeners = new Set<Listener>();

  constructor({ store, createId, now }: RepositoryDeps) {
    this.store = store;
    this.createId = createId;
    this.now = now ?? (() => new Date());
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Call after the store changed outside this repository, e.g. after a sync pull. */
  notifyRemoteChange(): void {
    this.emit('remote');
  }

  private emit(source: ChangeSource): void {
    for (const listener of this.listeners) listener(source);
  }

  list(): Promise<Task[]> {
    return this.store.listTasks();
  }

  pendingChanges(): Promise<number> {
    return this.store.countDirtyTasks();
  }

  async create(title: string): Promise<Task> {
    const clean = normalizeTaskTitle(title);
    if (!clean) throw new Error('A task needs a title.');
    const timestamp = this.now().toISOString();
    const task: Task = {
      id: this.createId(),
      userId: this.store.userId,
      title: clean,
      completed: false,
      createdAt: timestamp,
      updatedAt: timestamp,
      deletedAt: null,
    };
    await this.store.saveLocalChange(task);
    this.emit('local');
    return task;
  }

  async update(id: string, changes: Partial<Pick<Task, 'title' | 'completed'>>): Promise<Task> {
    const existing = await this.requireTask(id);
    const title = changes.title === undefined ? existing.title : normalizeTaskTitle(changes.title);
    if (!title) throw new Error('A task needs a title.');
    const task: Task = {
      ...existing,
      title,
      completed: changes.completed ?? existing.completed,
      updatedAt: this.nextTimestamp(existing.updatedAt),
    };
    await this.store.saveLocalChange(task);
    this.emit('local');
    return task;
  }

  toggle(id: string): Promise<Task> {
    return this.store.getTask(id).then((task) => {
      if (!task) throw new Error('Task not found.');
      return this.update(id, { completed: !task.completed });
    });
  }

  async remove(id: string): Promise<void> {
    const existing = await this.requireTask(id);
    const timestamp = this.nextTimestamp(existing.updatedAt);
    await this.store.saveLocalChange({ ...existing, deletedAt: timestamp, updatedAt: timestamp });
    this.emit('local');
  }

  private async requireTask(id: string): Promise<Task> {
    const task = await this.store.getTask(id);
    if (!task || task.deletedAt != null) throw new Error('Task not found.');
    const { dirty: _dirty, ...rest } = task;
    return rest;
  }

  /**
   * A new local timestamp that always differs from the previous one, even when
   * two edits happen within the same millisecond. Sync relies on this to tell
   * whether a row changed while it was being pushed.
   */
  private nextTimestamp(previous: string): string {
    const now = this.now().getTime();
    const prev = Date.parse(previous);
    const next = Number.isNaN(prev) || now > prev ? now : prev + 1;
    return new Date(next).toISOString();
  }
}
