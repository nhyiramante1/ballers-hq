import { describe, expect, it } from 'vitest';

import { sideLockProgress } from './lock-progress';

const base = {
  squad: { id: 'home', name: 'Riverside FC' },
  awaySquad: { id: 'away', name: 'Knollcrest United' },
  lockedAt: null,
  viewer: { viewerSquadId: 'home' as string | null },
  squadMatchSettings: { homeMinPlayers: 5, awayMinPlayers: 5 as number | null, homeConfirmed: 4, awayConfirmed: 4 },
};

describe('sideLockProgress', () => {
  it('shows each squad against its own number, the reader first, from both chairs', () => {
    const home = sideLockProgress(base)!;
    expect(home.rows.map((row) => [row.name, row.confirmed, row.needed, row.isViewers]))
      .toEqual([['Riverside FC', 4, 5, true], ['Knollcrest United', 4, 5, false]]);
    const away = sideLockProgress({ ...base, viewer: { viewerSquadId: 'away' } })!;
    expect(away.rows[0]).toMatchObject({ name: 'Knollcrest United', isViewers: true });
    expect(home.copy).toBe('Both squads still need players');
  });

  it('names the squad that is short, and says "your squad" to its own members', () => {
    const settings = { ...base.squadMatchSettings, homeConfirmed: 5, awayConfirmed: 3 };
    expect(sideLockProgress({ ...base, squadMatchSettings: settings })!.copy).toBe('Knollcrest United needs 2 more');
    expect(sideLockProgress({ ...base, viewer: { viewerSquadId: 'away' }, squadMatchSettings: settings })!.copy)
      .toBe('Your squad needs 2 more');
  });

  it('does not let a lopsided total read as nearly locked', () => {
    const lopsided = { ...base.squadMatchSettings, homeConfirmed: 9, awayConfirmed: 1 };
    expect(sideLockProgress({ ...base, squadMatchSettings: lopsided })!.copy).toBe('Knollcrest United needs 4 more');
  });

  it('waits for an unanswered challenge, and leaves ordinary matches to the total', () => {
    expect(sideLockProgress({ ...base, squadMatchSettings: { ...base.squadMatchSettings, awayMinPlayers: null } })!.copy)
      .toBe('Waiting for Knollcrest United to accept');
    // The invited squad's own members are asked, not told they are being waited on.
    expect(sideLockProgress({ ...base, viewer: { viewerSquadId: 'away' },
      squadMatchSettings: { ...base.squadMatchSettings, awayMinPlayers: null } })!.copy).toBe('Waiting for your answer');
    expect(sideLockProgress({ ...base, squadMatchSettings: null })).toBeNull();
    expect(sideLockProgress({ ...base, awaySquad: null })).toBeNull();
  });
});
