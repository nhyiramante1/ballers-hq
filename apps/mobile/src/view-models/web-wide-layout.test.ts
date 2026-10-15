import { describe, expect, it } from 'vitest';
import type { MatchDetail } from '@campus-ball/shared/contract';

import { homeMatchUsesColumns, homeWideSquad, usesWideWebLayout } from './web-wide-layout';

describe('Home match card layout', () => {
  it('stacks details above the pitch when the card itself is narrow, even in a desktop shell', () => {
    expect(homeMatchUsesColumns(0)).toBe(false);
    expect(homeMatchUsesColumns(640)).toBe(false);
    expect(homeMatchUsesColumns(759)).toBe(false);
    expect(homeMatchUsesColumns(760)).toBe(true);
    expect(homeMatchUsesColumns(1000)).toBe(true);
  });
});

describe('wide web layout boundary', () => {
  it('starts at 1024 CSS pixels on web', () => {
    expect(usesWideWebLayout('web', 1023)).toBe(false);
    expect(usesWideWebLayout('web', 1024)).toBe(true);
    expect(usesWideWebLayout('web', 1440)).toBe(true);
  });

  it('never changes native layout, even at tablet and desktop widths', () => {
    expect(usesWideWebLayout('ios', 1440)).toBe(false);
    expect(usesWideWebLayout('android', 1440)).toBe(false);
  });
});

describe('wide Home squad summary', () => {
  it('counts the viewed squad only and names its actual bench', () => {
    const match = {
      squad: { id: 'home', name: 'Riverside FC' },
      awaySquad: { id: 'away', name: 'Knollcrest United' },
      opponentName: null,
      opponentResponse: { status: 'accepted' },
      viewer: { viewerSquadId: 'away' },
      players: [
        { id: 'home-player', squadId: 'home', isVerified: true, rsvp: 'in', lineupSlot: { position: 'gk', index: 0 } },
        { id: 'away-placed', squadId: 'away', isVerified: true, rsvp: 'in', lineupSlot: { position: 'gk', index: 0 } },
        { id: 'away-bench', squadId: 'away', isVerified: true, rsvp: 'conditional', lineupSlot: null },
        { id: 'away-pending', squadId: 'away', isVerified: false, rsvp: 'in', lineupSlot: null },
      ],
    } as unknown as MatchDetail;

    expect(homeWideSquad(match, null)).toEqual({
      id: 'away',
      name: 'Knollcrest United',
      confirmed: 2,
      bench: 1,
    });
  });
});
