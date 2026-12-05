import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '@/lib/database.types';

import type { RemoteTasks, Task } from './types';

type TaskRow = Database['public']['Tables']['tasks']['Row'];
type TaskInsert = Database['public']['Tables']['tasks']['Insert'];

/**
 * Normalises a Postgres timestamp ("2026-01-02 03:04:05.123456+00") to a
 * millisecond-precision UTC ISO string ("2026-01-02T03:04:05.123Z"), so that
 * timestamps from the server and the device compare consistently as strings
 * and parse on every JavaScript engine.
 */
export function normalizeTimestamp(value: string): string {
  const match =
    /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})(?:\.(\d+))?(Z|[+-]\d{2}(?::?\d{2})?)?$/i.exec(
      value.trim(),
    );
  if (!match) return value;
  const [, date, time, fraction = '', zone = 'Z'] = match;
  const millis = fraction.padEnd(3, '0').slice(0, 3);
  let offset = zone.toUpperCase();
  if (offset !== 'Z') {
    offset = offset.length === 3 ? `${offset}:00` : offset.replace(/^([+-]\d{2})(\d{2})$/, '$1:$2');
  }
  const parsed = Date.parse(`${date}T${time}.${millis}${offset}`);
  return Number.isNaN(parsed) ? value : new Date(parsed).toISOString();
}

export function fromRow(row: TaskRow): Task {
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    completed: row.completed,
    createdAt: normalizeTimestamp(row.created_at),
    updatedAt: normalizeTimestamp(row.updated_at),
    deletedAt: row.deleted_at ? normalizeTimestamp(row.deleted_at) : null,
  };
}

/** `updated_at` is omitted on purpose: a database trigger sets it on every write. */
export function toInsert(task: Task): TaskInsert {
  return {
    id: task.id,
    user_id: task.userId,
    title: task.title,
    completed: task.completed,
    created_at: task.createdAt,
    deleted_at: task.deletedAt,
  };
}

const COLUMNS = 'id, user_id, title, completed, created_at, updated_at, deleted_at';

export function createSupabaseRemoteTasks(client: SupabaseClient<Database>): RemoteTasks {
  return {
    async upsert(tasks) {
      if (tasks.length === 0) return [];
      const { data, error } = await client
        .from('tasks')
        .upsert(tasks.map(toInsert), { onConflict: 'id' })
        .select(COLUMNS);
      if (error) throw error;
      return (data ?? []).map(fromRow);
    },

    async fetchChangedSince(since, limit) {
      // Row Level Security limits results to the signed-in user's rows.
      let query = client
        .from('tasks')
        .select(COLUMNS)
        .order('updated_at', { ascending: true })
        .order('id', { ascending: true })
        .limit(limit);
      if (since) query = query.gte('updated_at', since);
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []).map(fromRow);
    },
  };
}
