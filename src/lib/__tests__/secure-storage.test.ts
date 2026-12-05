import {
  createChunkedStorage,
  createMemoryBackend,
  DEFAULT_CHUNK_SIZE,
  MAX_CHUNKS,
  sanitizeKey,
  splitIntoChunks,
} from '../secure-storage';

describe('splitIntoChunks', () => {
  it('returns a single empty chunk for an empty string', () => {
    expect(splitIntoChunks('', 10)).toEqual(['']);
  });

  it('splits into chunks no longer than the limit and joins back losslessly', () => {
    const value = 'abcdefghijklmnopqrstuvwxyz';
    const chunks = splitIntoChunks(value, 5);
    expect(chunks.every((chunk) => chunk.length <= 5)).toBe(true);
    expect(chunks.join('')).toBe(value);
  });

  it('never separates a surrogate pair', () => {
    const value = 'ab😀cd😀😀ef';
    for (let size = 2; size <= 6; size += 1) {
      const chunks = splitIntoChunks(value, size);
      expect(chunks.join('')).toBe(value);
      for (const chunk of chunks) {
        const last = chunk.charCodeAt(chunk.length - 1);
        expect(last >= 0xd800 && last <= 0xdbff).toBe(false);
      }
    }
  });
});

describe('sanitizeKey', () => {
  it('replaces characters that expo-secure-store rejects', () => {
    expect(sanitizeKey('sb-abc:auth token/1')).toBe('sb-abc_auth_token_1');
    expect(sanitizeKey('valid.key_name-1')).toBe('valid.key_name-1');
  });
});

describe('createChunkedStorage', () => {
  it('round-trips small and large values', async () => {
    const storage = createChunkedStorage(createMemoryBackend());
    await storage.setItem('session', 'small');
    expect(await storage.getItem('session')).toBe('small');

    const large = JSON.stringify({ token: 'x'.repeat(5000), user: { name: 'Zoë 😀' } });
    await storage.setItem('session', large);
    expect(await storage.getItem('session')).toBe(large);
  });

  it('keeps every stored value under the secure-store size limit', async () => {
    const backend = createMemoryBackend();
    const storage = createChunkedStorage(backend);
    await storage.setItem('session', '€'.repeat(5000)); // 3 bytes per char in UTF-8
    for (const value of Object.values(backend.snapshot())) {
      expect(new TextEncoder().encode(value).length).toBeLessThan(2048);
    }
  });

  it('returns null for a missing key', async () => {
    const storage = createChunkedStorage(createMemoryBackend());
    expect(await storage.getItem('nothing')).toBeNull();
  });

  it('removes stale chunks when a value shrinks', async () => {
    const backend = createMemoryBackend();
    const storage = createChunkedStorage(backend, { chunkSize: 10 });
    await storage.setItem('k', 'x'.repeat(95)); // 10 chunks
    await storage.setItem('k', 'short'); // 1 chunk
    expect(await storage.getItem('k')).toBe('short');
    expect(Object.keys(backend.snapshot()).sort()).toEqual(['k.0', 'k.chunks']);
  });

  it('removeItem deletes every chunk', async () => {
    const backend = createMemoryBackend();
    const storage = createChunkedStorage(backend, { chunkSize: 10 });
    await storage.setItem('k', 'x'.repeat(50));
    await storage.removeItem('k');
    expect(backend.snapshot()).toEqual({});
    expect(await storage.getItem('k')).toBeNull();
  });

  it('treats an incomplete value as missing rather than returning garbage', async () => {
    const backend = createMemoryBackend();
    const storage = createChunkedStorage(backend, { chunkSize: 10 });
    await storage.setItem('k', 'x'.repeat(30));
    await backend.removeItem('k.1');
    expect(await storage.getItem('k')).toBeNull();
  });

  it('ignores a corrupted chunk count', async () => {
    const storage = createChunkedStorage(createMemoryBackend({ 'k.chunks': 'banana', 'k.0': 'x' }));
    expect(await storage.getItem('k')).toBeNull();
  });

  it('rejects values that would need too many chunks', async () => {
    const storage = createChunkedStorage(createMemoryBackend(), { chunkSize: 2 });
    await expect(storage.setItem('k', 'x'.repeat(2 * MAX_CHUNKS + 2))).rejects.toThrow(/too large/);
  });

  it('uses a default chunk size that is safe for 3-byte characters', () => {
    expect(DEFAULT_CHUNK_SIZE * 3).toBeLessThan(2048);
  });
});
