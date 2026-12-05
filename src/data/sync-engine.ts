import type { LocalStore, RemoteTasks, Task } from './types';

export const LAST_PULLED_AT_KEY = 'tasks.lastPulledAt';
export const LAST_SYNCED_AT_KEY = 'tasks.lastSyncedAt';

export type SyncResult = {
  pushed: number;
  pulled: number;
  syncedAt: string;
};

export type SyncEngineOptions = {
  store: LocalStore;
  remote: RemoteTasks;
  /** Rows per pull request. */
  pageSize?: number;
  /**
   * Pulls re-read this many milliseconds before the last cursor. Rows are
   * applied idempotently, so the overlap only costs a little bandwidth, and it
   * protects against rows committed slightly out of timestamp order.
   */
  overlapMs?: number;
  now?: () => Date;
};

/**
 * Offline-first sync for tasks.
 *
 * 1. Every change is written to the local store first and flagged as dirty,
 *    so the UI never waits for the network.
 * 2. `sync()` pushes dirty rows, then pulls everything that changed on the
 *    server since the last pull (incremental, cursor based).
 * 3. Conflicts resolve as "last write to reach the server wins". A row with
 *    unpushed local edits is never overwritten by a pull.
 *
 * Calls are single-flight: calling `sync()` while a sync is running returns
 * the running sync and schedules exactly one follow-up run.
 */
export class SyncEngine {
  private readonly store: LocalStore;
  private readonly remote: RemoteTasks;
  private readonly pageSize: number;
  private readonly overlapMs: number;
  private readonly now: () => Date;
  private running: Promise<SyncResult> | null = null;
  private rerunRequested = false;

  constructor({ store, remote, pageSize = 500, overlapMs = 5_000, now }: SyncEngineOptions) {
    this.store = store;
    this.remote = remote;
    this.pageSize = pageSize;
    this.overlapMs = overlapMs;
    this.now = now ?? (() => new Date());
  }

  get isRunning(): boolean {
    return this.running !== null;
  }

  sync(): Promise<SyncResult> {
    if (this.running) {
      this.rerunRequested = true;
      return this.running;
    }
    this.running = this.runLoop().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async runLoop(): Promise<SyncResult> {
    let total: SyncResult = { pushed: 0, pulled: 0, syncedAt: this.now().toISOString() };
    do {
      this.rerunRequested = false;
      const result = await this.runOnce();
      total = {
        pushed: total.pushed + result.pushed,
        pulled: total.pulled + result.pulled,
        syncedAt: result.syncedAt,
      };
    } while (this.rerunRequested);
    return total;
  }

  private async runOnce(): Promise<SyncResult> {
    const pushed = await this.push();
    const pulled = await this.pull();
    const syncedAt = this.now().toISOString();
    await this.store.setMeta(LAST_SYNCED_AT_KEY, syncedAt);
    return { pushed, pulled, syncedAt };
  }

  private async push(): Promise<number> {
    const dirty = await this.store.getDirtyTasks();
    if (dirty.length === 0) return 0;

    let pushed = 0;
    for (let start = 0; start < dirty.length; start += this.pageSize) {
      const batch = dirty.slice(start, start + this.pageSize);
      const saved = await this.remote.upsert(batch);
      const savedById = new Map(saved.map((task) => [task.id, task]));
      for (const local of batch) {
        const server = savedById.get(local.id);
        if (!server) continue;
        await this.store.markSynced(local.id, local.updatedAt, server.updatedAt);
        pushed += 1;
      }
    }
    return pushed;
  }

  private async pull(): Promise<number> {
    const lastPulledAt = await this.store.getMeta(LAST_PULLED_AT_KEY);
    let cursor = lastPulledAt ? subtractMs(lastPulledAt, this.overlapMs) : null;
    let newest = lastPulledAt;
    let pulled = 0;
    // Pages overlap at their boundaries (the cursor is inclusive), so skip
    // row versions this pull has already applied.
    const seen = new Set<string>();

    for (;;) {
      const page = await this.remote.fetchChangedSince(cursor, this.pageSize);
      if (page.length === 0) break;
      const fresh = page.filter((task) => {
        const version = `${task.id}@${task.updatedAt}`;
        if (seen.has(version)) return false;
        seen.add(version);
        return true;
      });
      if (fresh.length > 0) pulled += await this.store.applyRemoteChanges(fresh);

      const last = page[page.length - 1] as Task;
      if (!newest || last.updatedAt > newest) newest = last.updatedAt;
      if (page.length < this.pageSize) break;
      if (cursor === last.updatedAt) {
        // A full page that shares one timestamp would loop forever. With
        // per-row clock_timestamp() on the server this should never happen.
        throw new Error('Sync cannot make progress: too many rows share one timestamp.');
      }
      cursor = last.updatedAt;
    }

    if (newest && newest !== lastPulledAt) {
      await this.store.setMeta(LAST_PULLED_AT_KEY, newest);
    }
    return pulled;
  }
}

function subtractMs(iso: string, ms: number): string {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return iso;
  return new Date(time - ms).toISOString();
}
