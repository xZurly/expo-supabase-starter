import type { RemoteTasks, Task } from '@/data/types';

/**
 * An in-memory stand-in for the Supabase `tasks` table that mimics the parts
 * of the real backend sync depends on:
 *   - Row Level Security: a caller can only read and write their own rows.
 *   - The `set_updated_at` trigger: the server assigns `updated_at`.
 */
export class FakeRemote implements RemoteTasks {
  readonly rows = new Map<string, Task>();
  offline = false;
  upsertCalls = 0;
  fetchCalls: { since: string | null; limit: number }[] = [];
  /** Runs inside `upsert` before the rows are stored, to simulate in-flight edits. */
  beforeUpsert?: (tasks: Task[]) => Promise<void> | void;
  private clock: number;

  constructor(
    readonly userId: string,
    start = Date.parse('2026-01-01T00:00:00.000Z'),
  ) {
    this.clock = start;
  }

  /** A server timestamp that strictly increases on every write. */
  nextTimestamp(): string {
    this.clock += 1;
    return new Date(this.clock).toISOString();
  }

  /** Simulates another device writing directly to the server. */
  seed(task: Omit<Task, 'updatedAt'> & { updatedAt?: string }): Task {
    const stored = { ...task, updatedAt: this.nextTimestamp() } as Task;
    this.rows.set(stored.id, stored);
    return stored;
  }

  async upsert(tasks: Task[]): Promise<Task[]> {
    this.upsertCalls += 1;
    if (this.offline) throw new TypeError('Network request failed');
    await this.beforeUpsert?.(tasks);
    const saved: Task[] = [];
    for (const task of tasks) {
      const existing = this.rows.get(task.id);
      if (task.userId !== this.userId || (existing && existing.userId !== this.userId)) {
        throw Object.assign(new Error('new row violates row-level security policy'), {
          code: '42501',
        });
      }
      const stored = { ...task, updatedAt: this.nextTimestamp() };
      this.rows.set(task.id, stored);
      saved.push({ ...stored });
    }
    return saved;
  }

  async fetchChangedSince(since: string | null, limit: number): Promise<Task[]> {
    this.fetchCalls.push({ since, limit });
    if (this.offline) throw new TypeError('Network request failed');
    return [...this.rows.values()]
      .filter((task) => task.userId === this.userId)
      .filter((task) => since == null || task.updatedAt >= since)
      .sort((a, b) =>
        a.updatedAt === b.updatedAt ? (a.id < b.id ? -1 : 1) : a.updatedAt < b.updatedAt ? -1 : 1,
      )
      .slice(0, limit)
      .map((task) => ({ ...task }));
  }
}

let counter = 0;

/** Deterministic, valid UUIDs for tests. */
export function testUuid(seed?: number): string {
  const value = seed ?? ++counter;
  return `00000000-0000-4000-8000-${value.toString(16).padStart(12, '0')}`;
}

export const ALICE = '11111111-1111-4111-8111-111111111111';
export const BOB = '22222222-2222-4222-8222-222222222222';

export function makeTask(overrides: Partial<Task> = {}): Task {
  const timestamp = '2026-01-01T00:00:00.000Z';
  return {
    id: testUuid(),
    userId: ALICE,
    title: 'A task',
    completed: false,
    createdAt: timestamp,
    updatedAt: timestamp,
    deletedAt: null,
    ...overrides,
  };
}
