import { describe, expect, it } from 'vitest';

import {
  createMemoryHintStore,
  createSequencedHintStore,
  createWebHintStore,
  type HintStore,
} from '@/lib/hint-store';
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

  it('states that a conditional pledge counts before the match locks', () => {
    expect(FIRST_VISIT_HINTS['match-rsvp'].body).toContain('counts toward the lock number');
    expect(FIRST_VISIT_HINTS['match-rsvp'].body).toContain('becomes a firm yes when the match locks');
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

  it('serializes mounted-tab dismissals so a slower earlier write cannot resurrect one', async () => {
    let persisted: readonly string[] = [];
    let releaseFirst: (() => void) | undefined;
    let calls = 0;
    const inner: HintStore = {
      async read() { return persisted; },
      write(next) {
        calls += 1;
        if (calls === 1) {
          return new Promise<void>((resolve) => {
            releaseFirst = () => { persisted = [...next]; resolve(); };
          });
        }
        persisted = [...next];
        return Promise.resolve();
      },
    };
    const sequenced = createSequencedHintStore(inner);

    const first = sequenced.write(['squad']);
    const second = sequenced.write(['squad', 'profile']);
    await Promise.resolve();
    expect(calls).toBe(1);

    releaseFirst?.();
    await Promise.all([first, second]);
    expect(persisted).toEqual(['squad', 'profile']);
  });
});
