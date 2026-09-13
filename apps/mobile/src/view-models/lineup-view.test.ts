import type { MatchPlayer } from '@campus-ball/shared/contract';
import { describe, expect, it } from 'vitest';

import { lineupView, ownSidePlayers, viewedSquadId } from './lineup-view';

const HOME = 'squad-home';
const AWAY = 'squad-away';

function player(over: Partial<MatchPlayer> & { id: string }): MatchPlayer {
  return {
    squadId: null,
    userId: null,
    displayName: 'Player',
    avatarUrl: null,
    rsvp: 'in',
    rsvpAt: '2026-09-13T10:00:00.000Z',
    source: 'app',
    isVerified: true,
    checkedInAt: null,
    attendance: 'unknown',
    team: null,
    lineupSlot: null,
    badge: 'new',
    ...over,
  };
}

const placed = { position: 'mid' as const, ordinal: 1 };

describe('lineupView', () => {
  it('draws both sides for an ordinary match, which has no opponent squad to wait on', () => {
    const match = {
      squad: { id: HOME },
      awaySquad: null,
      players: [player({ id: 'p1', team: 'a', lineupSlot: placed })],
    };
    expect(lineupView(match, 'viewer')).toBe('both-sides');
  });

  it('shows one side while the opposing squad has placed nobody', () => {
    const match = {
      squad: { id: HOME },
      awaySquad: { id: AWAY },
      players: [
        player({ id: 'p1', squadId: HOME, userId: 'viewer', lineupSlot: placed }),
        player({ id: 'p2', squadId: AWAY }),
      ],
    };
    expect(lineupView(match, 'viewer')).toBe('own-side-only');
  });

  it('returns to both sides as soon as one opposing player is placed', () => {
    const match = {
      squad: { id: HOME },
      awaySquad: { id: AWAY },
      players: [
        player({ id: 'p1', squadId: HOME, userId: 'viewer', lineupSlot: placed }),
        player({ id: 'p2', squadId: AWAY, lineupSlot: placed }),
      ],
    };
    expect(lineupView(match, 'viewer')).toBe('both-sides');
  });

  /**
   * The side on show follows the viewer, not whichever squad called the ball. An away member is
   * not a spectator of their own lineup. Whether *both* halves draw is a separate fact: it depends
   * only on whether the other half has anything in it, so if the visibility rules later stop
   * sending the opponent's slots, this returns to one side without changing.
   */
  it('reads the viewed side from the viewer, not from which squad called the ball', () => {
    const match = {
      squad: { id: HOME },
      awaySquad: { id: AWAY },
      players: [
        player({ id: 'p1', squadId: HOME, lineupSlot: placed }),
        player({ id: 'p2', squadId: AWAY, userId: 'viewer' }),
      ],
    };
    expect(viewedSquadId(match, 'viewer')).toBe(AWAY);
    expect(lineupView(match, 'viewer')).toBe('both-sides');
  });

  it('gives an away viewer the single-side pitch once the host half is empty too', () => {
    const match = {
      squad: { id: HOME },
      awaySquad: { id: AWAY },
      players: [
        player({ id: 'p1', squadId: HOME }),
        player({ id: 'p2', squadId: AWAY, userId: 'viewer', lineupSlot: placed }),
      ],
    };
    expect(viewedSquadId(match, 'viewer')).toBe(AWAY);
    expect(lineupView(match, 'viewer')).toBe('own-side-only');
  });

  it('falls back to the squad that called the ball when the viewer has no row', () => {
    const match = {
      squad: { id: HOME },
      awaySquad: { id: AWAY },
      players: [player({ id: 'p1', squadId: HOME, lineupSlot: placed })],
    };
    expect(viewedSquadId(match, 'stranger')).toBe(HOME);
    expect(lineupView(match, 'stranger')).toBe('own-side-only');
  });

  it('keeps only the viewed squad on a single-side pitch', () => {
    const match = {
      squad: { id: HOME },
      awaySquad: { id: AWAY },
      players: [
        player({ id: 'p1', squadId: HOME, userId: 'viewer', lineupSlot: placed }),
        player({ id: 'p2', squadId: AWAY, lineupSlot: placed }),
        player({ id: 'p3', squadId: HOME }),
      ],
    };
    expect(ownSidePlayers(match, 'viewer').map((row) => row.id)).toEqual(['p1', 'p3']);
  });
});
