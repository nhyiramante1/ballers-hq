import { describe, expect, it, vi } from 'vitest';
import { createRevealSeenStore, revealSeenKey } from './reveal-seen-store';

function memory() {
  const map = new Map<string, string>();
  return { getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => { map.set(key, value); } };
}

describe('device-local per-viewer, per-match reveal seen state', () => {
  it('persists across launches without leaking to another viewer or match', async () => {
    const storage = memory();
    const first = createRevealSeenStore(storage);
    const key = revealSeenKey('viewer', 'match');
    expect(first.snapshot(key)).toBeNull();
    await first.load(key);
    expect(first.snapshot(key)).toBe(false);
    const listener = vi.fn();
    const unsubscribe = first.subscribe(listener);
    first.markSeen(key);
    await Promise.resolve();
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    const restarted = createRevealSeenStore(storage);
    await restarted.load(key);
    expect(restarted.snapshot(key)).toBe(true);
    for (const other of [revealSeenKey('other-viewer', 'match'), revealSeenKey('viewer', 'other-match')]) {
      await restarted.load(other);
      expect(restarted.snapshot(other)).toBe(false);
    }
  });
  it('does not let an older read overwrite a tap during hydration', async () => {
    let resolve!: (value: string | null) => void;
    const store = createRevealSeenStore({ getItem: () => new Promise<string | null>(done => { resolve = done; }), setItem: vi.fn() });
    const loading = store.load('key');
    await Promise.resolve();
    store.markSeen('key');
    resolve(null);
    await loading;
    expect(store.snapshot('key')).toBe(true);
  });
  it('keeps session state when storage is blocked, and ignores invalid values', async () => {
    const store = createRevealSeenStore({ getItem: () => { throw Error('blocked'); }, setItem: () => { throw Error('blocked'); } });
    await store.load('key');
    expect(store.snapshot('key')).toBe(false);
    store.markSeen('key');
    await Promise.resolve();
    expect(store.snapshot('key')).toBe(true);
    const corrupt = createRevealSeenStore({ ...memory(), getItem: () => 'true' });
    await corrupt.load('key');
    expect(corrupt.snapshot('key')).toBe(false);
  });
  it('uses distinct secure-store-safe keys even with punctuation or Unicode identifiers', () => {
    expect(revealSeenKey('a.b', 'c')).not.toBe(revealSeenKey('a', 'b.c'));
    expect(revealSeenKey('👋/a', 'match:#1')).toMatch(/^[\w.-]+$/);
  });
});
