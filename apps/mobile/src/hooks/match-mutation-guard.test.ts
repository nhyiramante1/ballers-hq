import { describe, expect, it, vi } from 'vitest';
import { createMatchMutationGuard } from './match-mutation-guard';

describe('match mutation single flight', () => {
  it('rejects a same-frame second tap until the first request settles', async () => {
    const run = createMatchMutationGuard();
    let finish!: (value: string) => void;
    const first = run(() => new Promise<string>(resolve => { finish = resolve; }));
    const second = vi.fn(async () => 'undo');
    expect(await run(second)).toBeNull();
    expect(second).not.toHaveBeenCalled();
    finish('vouched');
    expect(await first).toBe('vouched');
    expect(await run(second)).toBe('undo');
  });

  it('releases after a rejected request so retry is possible', async () => {
    const run = createMatchMutationGuard();
    await expect(run(async () => { throw new Error('offline'); })).rejects.toThrow('offline');
    expect(await run(async () => 'retried')).toBe('retried');
  });
});
