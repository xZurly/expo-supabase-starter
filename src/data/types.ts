/** A task as the app sees it. Timestamps are ISO 8601 strings. */
export type Task = {
  id: string;
  userId: string;
  title: string;
  completed: boolean;
  createdAt: string;
  /** Last modification. Local time while unsynced, server time after a sync. */
  updatedAt: string;
  /** Soft-delete marker so deletions can be synced. */
  deletedAt: string | null;
};

/** A task plus local bookkeeping. `dirty` means it has changes not yet pushed. */
export type LocalTask = Task & { dirty: boolean };

/**
 * Local, per-account persistence. Each signed-in account gets its own store
 * (its own SQLite file on native), so accounts never share rows.
 */
export interface LocalStore {
  readonly userId: string;
  /** Visible (non-deleted) tasks, newest first. */
  listTasks(): Promise<Task[]>;
  getTask(id: string): Promise<LocalTask | null>;
  /** Saves a local change and marks it for upload. */
  saveLocalChange(task: Task): Promise<void>;
  /** Tasks with changes that have not been pushed yet, oldest change first. */
  getDirtyTasks(): Promise<Task[]>;
  countDirtyTasks(): Promise<number>;
  /**
   * Marks a pushed task as synced and adopts the server timestamp, but only if
   * it was not modified again while the push was in flight.
   */
  markSynced(id: string, pushedUpdatedAt: string, serverUpdatedAt: string): Promise<void>;
  /** Applies rows pulled from the server. Rows with unpushed local edits are skipped. */
  applyRemoteChanges(tasks: Task[]): Promise<number>;
  getMeta(key: string): Promise<string | null>;
  setMeta(key: string, value: string): Promise<void>;
  close(): Promise<void>;
}

/** The server side of sync. Implemented with Supabase in remote-tasks.ts. */
export interface RemoteTasks {
  /** Inserts or updates tasks and returns them as stored on the server. */
  upsert(tasks: Task[]): Promise<Task[]>;
  /** Returns tasks changed at or after `since` (all tasks when null), oldest first. */
  fetchChangedSince(since: string | null, limit: number): Promise<Task[]>;
}

export type SyncPhase = 'idle' | 'syncing' | 'offline' | 'error';

export type SyncState = {
  phase: SyncPhase;
  pendingChanges: number;
  lastSyncedAt: string | null;
  error: string | null;
};
