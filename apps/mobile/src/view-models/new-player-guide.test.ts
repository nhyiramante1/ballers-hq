import { describe, expect, it } from 'vitest';

import { NEW_PLAYER_GUIDE } from './new-player-guide';

describe('new-player guide', () => {
  it('explains the four things a newcomer would not guess, each with its own drawing', () => {
    expect(NEW_PLAYER_GUIDE.map((card) => card.drawing)).toEqual(['rsvp', 'lock', 'teams', 'after']);
    const all = NEW_PLAYER_GUIDE.map((card) => card.body).join(' ');
    expect(NEW_PLAYER_GUIDE[0]?.title).toContain('In if it locks');
    expect(all).toContain('locks');
    expect(all).toContain('ratings');
    expect(all).toContain('show rate');
    expect(NEW_PLAYER_GUIDE[0]?.body).toContain('counts toward the lock number');
    expect(NEW_PLAYER_GUIDE[0]?.body).toContain('only when the match locks');
  });

  it('keeps each card short enough to read at a glance', () => {
    for (const card of NEW_PLAYER_GUIDE) expect(card.body.length).toBeLessThanOrEqual(130);
  });
});
