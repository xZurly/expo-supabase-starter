/* eslint-disable @typescript-eslint/no-require-imports */
import type { SqlDatabase, SqlValue } from '@/data/sqlite-store';

type Statement = {
  run(...params: SqlValue[]): unknown;
  all(...params: SqlValue[]): unknown[];
  get(...params: SqlValue[]): unknown;
};
type DatabaseSync = {
  exec(sql: string): void;
  prepare(sql: string): Statement;
  close(): void;
};
type NodeSqlite = { DatabaseSync: new (path: string) => DatabaseSync };

/**
 * Node 22.13+ ships a built-in SQLite driver (`node:sqlite`). When available,
 * tests run the real SQL from sqlite-store.ts against it, so schema and query
 * mistakes are caught without a device. Returns null when unavailable.
 */
export function loadNodeSqlite(): NodeSqlite | null {
  try {
    return require('node:sqlite') as NodeSqlite;
  } catch {
    return null;
  }
}

export function createNodeSqliteDatabase(sqlite: NodeSqlite): SqlDatabase {
  const db = new sqlite.DatabaseSync(':memory:');
  return {
    async execAsync(source) {
      db.exec(source);
    },
    async runAsync(source, params) {
      return db.prepare(source).run(...params);
    },
    async getAllAsync<T>(source: string, params: SqlValue[]) {
      return db
        .prepare(source)
        .all(...params)
        .map((row) => ({ ...(row as object) })) as T[];
    },
    async getFirstAsync<T>(source: string, params: SqlValue[]) {
      const row = db.prepare(source).get(...params);
      return row ? ({ ...(row as object) } as T) : null;
    },
    async withTransactionAsync(task) {
      db.exec('BEGIN');
      try {
        await task();
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    async closeAsync() {
      db.close();
    },
  };
}
