/**
 * A storage adapter for Supabase Auth that keeps the session in the platform's
 * secure enclave (iOS Keychain / Android Keystore via expo-secure-store).
 *
 * Supabase sessions are JSON documents that regularly exceed 2 KB, and some
 * platform versions reject secure-store values above roughly 2048 bytes. This
 * adapter transparently splits large values into chunks, so the whole session
 * stays in secure storage instead of falling back to plain-text storage.
 *
 * Everything here is platform agnostic: the actual backend is injected, which
 * keeps this module easy to test.
 */

export interface KeyValueBackend {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/** Characters per chunk. Kept well below 2048 bytes, even for multi-byte characters. */
export const DEFAULT_CHUNK_SIZE = 600;
/** Upper bound to protect against corrupted chunk counts. 128 * 600 chars = ~75 KB. */
export const MAX_CHUNKS = 128;

/** expo-secure-store keys may only contain letters, digits, ".", "-" and "_". */
export function sanitizeKey(key: string): string {
  return key.replace(/[^A-Za-z0-9._-]/g, '_');
}

/**
 * Splits a string into chunks of at most `size` UTF-16 code units without ever
 * separating a surrogate pair (which would corrupt emoji and other characters).
 */
export function splitIntoChunks(value: string, size: number): string[] {
  if (size < 2) throw new Error('Chunk size must be at least 2.');
  if (value.length === 0) return [''];
  const chunks: string[] = [];
  let start = 0;
  while (start < value.length) {
    let end = Math.min(start + size, value.length);
    if (end < value.length) {
      const lastCode = value.charCodeAt(end - 1);
      const isHighSurrogate = lastCode >= 0xd800 && lastCode <= 0xdbff;
      if (isHighSurrogate) end -= 1;
    }
    chunks.push(value.slice(start, end));
    start = end;
  }
  return chunks;
}

export type ChunkedStorageOptions = {
  chunkSize?: number;
};

export function createChunkedStorage(
  backend: KeyValueBackend,
  { chunkSize = DEFAULT_CHUNK_SIZE }: ChunkedStorageOptions = {},
): KeyValueBackend {
  const countKey = (key: string) => `${sanitizeKey(key)}.chunks`;
  const chunkKey = (key: string, index: number) => `${sanitizeKey(key)}.${index}`;

  async function readCount(key: string): Promise<number> {
    const raw = await backend.getItem(countKey(key));
    if (raw == null) return 0;
    const count = Number.parseInt(raw, 10);
    return Number.isInteger(count) && count > 0 && count <= MAX_CHUNKS ? count : 0;
  }

  async function removeChunks(key: string, from: number, to: number) {
    for (let index = from; index < to; index += 1) {
      await backend.removeItem(chunkKey(key, index));
    }
  }

  return {
    async getItem(key) {
      const count = await readCount(key);
      if (count === 0) return null;
      const parts: string[] = [];
      for (let index = 0; index < count; index += 1) {
        const part = await backend.getItem(chunkKey(key, index));
        // A missing chunk means the value is incomplete. Treat it as absent.
        if (part == null) return null;
        parts.push(part);
      }
      return parts.join('');
    },

    async setItem(key, value) {
      const chunks = splitIntoChunks(value, chunkSize);
      if (chunks.length > MAX_CHUNKS) {
        throw new Error(`Value for "${key}" is too large for secure storage.`);
      }
      const previousCount = await readCount(key);
      for (let index = 0; index < chunks.length; index += 1) {
        await backend.setItem(chunkKey(key, index), chunks[index] ?? '');
      }
      await backend.setItem(countKey(key), String(chunks.length));
      if (previousCount > chunks.length) {
        await removeChunks(key, chunks.length, previousCount);
      }
    },

    async removeItem(key) {
      const count = await readCount(key);
      await backend.removeItem(countKey(key));
      await removeChunks(key, 0, Math.max(count, 1));
    },
  };
}

/** In-memory backend, used by tests and as a fallback when no storage exists (e.g. SSR). */
export function createMemoryBackend(initial: Record<string, string> = {}): KeyValueBackend & {
  snapshot(): Record<string, string>;
} {
  const data = new Map(Object.entries(initial));
  return {
    async getItem(key) {
      return data.has(key) ? (data.get(key) as string) : null;
    },
    async setItem(key, value) {
      data.set(key, value);
    },
    async removeItem(key) {
      data.delete(key);
    },
    snapshot() {
      return Object.fromEntries(data);
    },
  };
}
