import type { LocalStore, LocalTask, Task } from './types';
import { assertValidUserId } from './user-scope';

export type SqlValue = string | number | null;

/**
 * The subset of expo-sqlite's `SQLiteDatabase` this store needs. Keeping it as
 * an interface lets tests run the same SQL against another SQLite driver.
 */
export interface SqlDatabase {
  execAsync(source: string): Promise<void>;
  runAsync(source: string, params: SqlValue[]): Promise<unknown>;
  getAllAsync<T>(source: string, params: SqlValue[]): Promise<T[]>;
  getFirstAsync<T>(source: string, params: SqlValue[]): Promise<T | null>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
  closeAsync(): Promise<void>;
}

type TaskRow = {
  id: string;
  user_id: string;
  title: string;
  completed: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  dirty: number;
};

/**
 * Ordered schema migrations. Append new entries; never edit shipped ones.
 * The index + 1 is stored in `PRAGMA user_version`.
 */
export const MIGRATIONS: readonly string[] = [
  `
  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    completed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    dirty INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS tasks_visible_idx ON tasks (deleted_at, created_at DESC);
  CREATE INDEX IF NOT EXISTS tasks_dirty_idx ON tasks (dirty, updated_at);
  CREATE TABLE IF NOT EXISTS meta (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );
  `,
];

export async function migrate(db: SqlDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version', []);
  const current = row?.user_version ?? 0;
  for (let version = current; version < MIGRATIONS.length; version += 1) {
    const sql = MIGRATIONS[version] as string;
    await db.withTransactionAsync(async () => {
      await db.execAsync(sql);
      await db.execAsync(`PRAGMA user_version = ${version + 1}`);
    });
  }
}

function toTask(row: TaskRow): Task {
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    completed: row.completed === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

const UPSERT_SQL = `
  INSERT INTO tasks (id, user_id, title, completed, created_at, updated_at, deleted_at, dirty)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET
    title = excluded.title,
    completed = excluded.completed,
    created_at = excluded.created_at,
    updated_at = excluded.updated_at,
    deleted_at = excluded.deleted_at,
    dirty = excluded.dirty
`;

function upsertParams(task: Task, dirty: boolean): SqlValue[] {
  return [
    task.id,
    task.userId,
    task.title,
    task.completed ? 1 : 0,
    task.createdAt,
    task.updatedAt,
    task.deletedAt,
    dirty ? 1 : 0,
  ];
}

/** SQLite-backed LocalStore. One database file per account (see user-scope.ts). */
export class SQLiteStore implements LocalStore {
  readonly userId: string;

  private constructor(
    private readonly db: SqlDatabase,
    userId: string,
  ) {
    this.userId = assertValidUserId(userId);
  }

  static async open(db: SqlDatabase, userId: string): Promise<SQLiteStore> {
    await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    await migrate(db);
    return new SQLiteStore(db, userId);
  }

  async listTasks(): Promise<Task[]> {
    const rows = await this.db.getAllAsync<TaskRow>(
      'SELECT * FROM tasks WHERE deleted_at IS NULL AND user_id = ? ORDER BY created_at DESC, id DESC',
      [this.userId],
    );
    return rows.map(toTask);
  }

  async getTask(id: string): Promise<LocalTask | null> {
    const row = await this.db.getFirstAsync<TaskRow>(
      'SELECT * FROM tasks WHERE id = ? AND user_id = ?',
      [id, this.userId],
    );
    return row ? { ...toTask(row), dirty: row.dirty === 1 } : null;
  }

  async saveLocalChange(task: Task): Promise<void> {
    if (task.userId !== this.userId) throw new Error('Task belongs to a different account.');
    await this.db.runAsync(UPSERT_SQL, upsertParams(task, true));
  }

  async getDirtyTasks(): Promise<Task[]> {
    const rows = await this.db.getAllAsync<TaskRow>(
      'SELECT * FROM tasks WHERE dirty = 1 AND user_id = ? ORDER BY updated_at ASC',
      [this.userId],
    );
    return rows.map(toTask);
  }

  async countDirtyTasks(): Promise<number> {
    const row = await this.db.getFirstAsync<{ count: number }>(
      'SELECT COUNT(*) AS count FROM tasks WHERE dirty = 1 AND user_id = ?',
      [this.userId],
    );
    return row?.count ?? 0;
  }

  async markSynced(id: string, pushedUpdatedAt: string, serverUpdatedAt: string): Promise<void> {
    await this.db.withTransactionAsync(async () => {
      // Tombstones the server has acknowledged are no longer needed locally.
      await this.db.runAsync(
        'DELETE FROM tasks WHERE id = ? AND user_id = ? AND dirty = 1 AND updated_at = ? AND deleted_at IS NOT NULL',
        [id, this.userId, pushedUpdatedAt],
      );
      await this.db.runAsync(
        'UPDATE tasks SET dirty = 0, updated_at = ? WHERE id = ? AND user_id = ? AND dirty = 1 AND updated_at = ?',
        [serverUpdatedAt, id, this.userId, pushedUpdatedAt],
      );
    });
  }

  async applyRemoteChanges(remote: Task[]): Promise<number> {
    let applied = 0;
    await this.db.withTransactionAsync(async () => {
      for (const task of remote) {
        if (task.userId !== this.userId) continue;
        const existing = await this.db.getFirstAsync<{ dirty: number }>(
          'SELECT dirty FROM tasks WHERE id = ?',
          [task.id],
        );
        if (existing?.dirty === 1) continue;
        if (task.deletedAt != null) {
          if (existing) {
            await this.db.runAsync('DELETE FROM tasks WHERE id = ?', [task.id]);
            applied += 1;
          }
          continue;
        }
        await this.db.runAsync(UPSERT_SQL, upsertParams(task, false));
        applied += 1;
      }
    });
    return applied;
  }

  async getMeta(key: string): Promise<string | null> {
    const row = await this.db.getFirstAsync<{ value: string }>(
      'SELECT value FROM meta WHERE key = ?',
      [key],
    );
    return row?.value ?? null;
  }

  async setMeta(key: string, value: string): Promise<void> {
    await this.db.runAsync(
      'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      [key, value],
    );
  }

  async close(): Promise<void> {
    await this.db.closeAsync();
  }
}
