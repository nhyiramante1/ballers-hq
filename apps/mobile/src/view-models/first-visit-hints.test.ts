import { describe, expect, it } from 'vitest';

import { createMemoryHintStore, createWebHintStore } from '@/lib/hint-store';
import { FIRST_VISIT_HINTS, hintIsDue, markHintSeen } from './first-visit-hints';

describe('first-visit hints', () => {
  it('waits for the store before showing, then shows only unseen hints', () => {
    expect(hintIsDue(null, 'squad')).toBe(false);
    expect(hintIsDue([], 'squad')).toBe(true);
    expect(hintIsDue(['squad'], 'squad')).toBe(false);
    expect(hintIsDue(['squad'], 'profile')).toBe(true);
  });

  it('records a hint once', () => {
    expect(markHintSeen(['squad'], 'squad')).toEqual(['squad']);
    expect(markHintSeen(['squad'], 'profile')).toEqual(['squad', 'profile']);
  });

  it('keeps every hint to two short sentences at most', () => {
    for (const hint of Object.values(FIRST_VISIT_HINTS)) {
      expect(hint.body.split(/[.!?](\s|$)/).filter((part) => part.trim().length > 1).length).toBeLessThanOrEqual(2);
      expect(hint.body.length).toBeLessThanOrEqual(140);
    }
  });

  it('round-trips the seen list and survives corrupt or blocked storage', async () => {
    const memory = createMemoryHintStore();
    await memory.write(['squad']);
    expect(await memory.read()).toEqual(['squad']);

    const corrupt = createWebHintStore({ getItem: () => '{not json', setItem: () => undefined });
    expect(await corrupt.read()).toEqual([]);

    const blocked = createWebHintStore({
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('blocked'); },
    });
    expect(await blocked.read()).toEqual([]);
    await expect(blocked.write(['squad'])).resolves.toBeUndefined();
  });
});
