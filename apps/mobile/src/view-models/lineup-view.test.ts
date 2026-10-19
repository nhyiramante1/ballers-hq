import type { MatchPlayer } from '@campus-ball/shared/contract';
import { resolveSquadLineupView } from '@campus-ball/shared/squad';
import { describe, expect, it } from 'vitest';
import { benchPlayers } from './bench';

import {
  canChooseLineupView,
  lineupViewToggle,
  editablePlayers,
  editableTeams,
  lineupView,
  ownSidePlayers,
  viewedSquadId,
  visibleLineupPlayers,
} from './lineup-view';

const HOME = 'squad-home';
const AWAY = 'squad-away';

/** No answer authority: these cases exercise the roster fallback on purpose. */
const VIEWER = { canRespondForAwaySquad: false };

it('keeps an ordinary two-team pitch and bench on the same roster even with null squad IDs', () => {
  const players = [player({ id: 'on', team: 'a', lineupSlot: { position: 'mid', ordinal: 1 } }), player({ id: 'bench' })];
  const match = { squad: { id: HOME, name: 'Home' }, awaySquad: null, viewer: VIEWER, players };
  expect(visibleLineupPlayers(match, null)).toBe(players);
  expect(benchPlayers(visibleLineupPlayers(match, null)).map(p => p.id)).toEqual(['bench']);
});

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
      squad: { id: HOME, name: 'Home FC' },
      awaySquad: null,
      viewer: VIEWER,
      players: [player({ id: 'p1', team: 'a', lineupSlot: placed })],
    };
    expect(lineupView(match, 'viewer')).toBe('both-sides');
  });

  it('draws a typed off-app opponent as one home side even without squadId roster rows', () => {
    const match = {
      squad: { id: HOME, name: 'Home FC' },
      awaySquad: null,
      opponentName: 'Eastside Rovers',
      viewer: VIEWER,
      players: [
        player({ id: 'ours-placed', team: 'a', lineupSlot: placed }),
        player({ id: 'ours-unplaced' }),
        player({ id: 'old-team-b', team: 'b', lineupSlot: placed }),
      ],
    };
    expect(lineupView(match, 'viewer')).toBe('own-side-only');
    expect(ownSidePlayers(match, 'viewer').map((row) => row.id))
      .toEqual(['ours-placed', 'ours-unplaced']);
    expect(editableTeams(match, 'viewer')).toEqual(['a']);
    expect(editablePlayers(match, 'viewer').map((row) => row.id))
      .toEqual(['ours-placed', 'ours-unplaced', 'old-team-b']);
  });

  it('shows one side while the opposing squad has placed nobody', () => {
    const match = {
      squad: { id: HOME, name: 'Home FC' },
      awaySquad: { id: AWAY, name: 'Away FC' },
      viewer: VIEWER,
      players: [
        player({ id: 'p1', squadId: HOME, userId: 'viewer', lineupSlot: placed }),
        player({ id: 'p2', squadId: AWAY }),
      ],
    };
    expect(lineupView(match, 'viewer')).toBe('own-side-only');
  });

  it('returns to both sides as soon as one opposing player is placed', () => {
    const match = {
      squad: { id: HOME, name: 'Home FC' },
      awaySquad: { id: AWAY, name: 'Away FC' },
      viewer: VIEWER,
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
      squad: { id: HOME, name: 'Home FC' },
      awaySquad: { id: AWAY, name: 'Away FC' },
      viewer: VIEWER,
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
      squad: { id: HOME, name: 'Home FC' },
      awaySquad: { id: AWAY, name: 'Away FC' },
      viewer: VIEWER,
      players: [
        player({ id: 'p1', squadId: HOME }),
        player({ id: 'p2', squadId: AWAY, userId: 'viewer', lineupSlot: placed }),
      ],
    };
    expect(viewedSquadId(match, 'viewer')).toBe(AWAY);
    expect(lineupView(match, 'viewer')).toBe('own-side-only');
  });

  /**
   * The reported defect. An invited squad's members hold no row in the host's match until they
   * answer, so a roster-only fallback handed them the opposition as their own side: the owner saw
   * "Knollcrest United · the other squad has not shared theirs" on a challenge sent *to* them.
   */
  it('gives an invited squad its own side before it has a single player row', () => {
    const match = {
      squad: { id: HOME, name: 'Home FC' },
      awaySquad: { id: AWAY, name: 'Away FC' },
      players: [player({ id: 'p1', squadId: HOME, lineupSlot: placed })],
      viewer: { canRespondForAwaySquad: true },
    };
    expect(viewedSquadId(match, 'invited')).toBe(AWAY);
  });

  it('falls back to the squad that called the ball when the viewer has no row', () => {
    const match = {
      squad: { id: HOME, name: 'Home FC' },
      awaySquad: { id: AWAY, name: 'Away FC' },
      viewer: VIEWER,
      players: [player({ id: 'p1', squadId: HOME, lineupSlot: placed })],
    };
    expect(viewedSquadId(match, 'stranger')).toBe(HOME);
    expect(lineupView(match, 'stranger')).toBe('own-side-only');
  });

  it('keeps only the viewed squad on a single-side pitch', () => {
    const match = {
      squad: { id: HOME, name: 'Home FC' },
      awaySquad: { id: AWAY, name: 'Away FC' },
      viewer: VIEWER,
      players: [
        player({ id: 'p1', squadId: HOME, userId: 'viewer', lineupSlot: placed }),
        player({ id: 'p2', squadId: AWAY, lineupSlot: placed }),
        player({ id: 'p3', squadId: HOME }),
      ],
    };
    expect(ownSidePlayers(match, 'viewer').map((row) => row.id)).toEqual(['p1', 'p3']);
  });

  it.each([[HOME, 'home-bench'], [AWAY, 'away-bench']] as const)(
    'shows the %s chair only its own bench on the match screen and in the editor',
    (viewerSquadId, expectedBench) => {
      const match = {
        squad: { id: HOME, name: 'Home FC' },
        awaySquad: { id: AWAY, name: 'Away FC' },
        viewer: { ...VIEWER, viewerSquadId },
        players: [
          player({ id: 'home-starter', squadId: HOME, team: 'a', lineupSlot: placed }),
          player({ id: 'home-bench', squadId: HOME }),
          player({ id: 'away-starter', squadId: AWAY, team: 'b', lineupSlot: placed }),
          player({ id: 'away-bench', squadId: AWAY }),
        ],
      };
      expect(benchPlayers(ownSidePlayers(match, null)).map(row => row.id)).toEqual([expectedBench]);
      expect(benchPlayers(editablePlayers(match, null)).map(row => row.id)).toEqual([expectedBench]);
    },
  );
});

describe('editableTeams', () => {
  const squadMatch = {
    squad: { id: HOME, name: 'Home FC' },
    awaySquad: { id: AWAY, name: 'Away FC' },
    players: [
      player({ id: 'h1', squadId: HOME, userId: 'h1' }),
      player({ id: 'a1', squadId: AWAY, userId: 'a1' }),
    ],
    viewer: VIEWER,
  };

  it('leaves an ordinary match owning both teams', () => {
    const ordinary = { ...squadMatch, awaySquad: null };
    expect(editableTeams(ordinary, 'h1')).toEqual(['a', 'b']);
    expect(editablePlayers(ordinary, 'h1')).toHaveLength(2);
  });

  /**
   * The owner's report, and the server has always refused it: slice 3 raises `lineup_conflict`
   * for a cross-side move, so the editor was offering a drop that could only fail.
   */
  it('gives a squad match exactly one editable side, the viewer’s own', () => {
    expect(editableTeams(squadMatch, 'h1')).toEqual(['a']);
    expect(editableTeams(squadMatch, 'a1')).toEqual(['b']);
  });

  it('offers only the viewer’s own squad as placeable players', () => {
    expect(editablePlayers(squadMatch, 'h1').map((row) => row.id)).toEqual(['h1']);
    expect(editablePlayers(squadMatch, 'a1').map((row) => row.id)).toEqual(['a1']);
  });

  it('reads the away side from answer authority when the viewer has no row yet', () => {
    const noRow = { ...squadMatch, viewer: { canRespondForAwaySquad: true } };
    expect(editableTeams(noRow, 'stranger')).toEqual(['b']);
  });
});

describe('what a one-sided editor may show and save', () => {
  const squadMatch = {
    squad: { id: HOME, name: 'Home FC' },
    awaySquad: { id: AWAY, name: 'Away FC' },
    players: [
      player({ id: 'h1', squadId: HOME, userId: 'h1' }),
      player({ id: 'h2', squadId: HOME, userId: 'h2' }),
      player({ id: 'a1', squadId: AWAY, userId: 'a1' }),
    ],
    viewer: VIEWER,
  };

  /**
   * Codex Third's P1: the rule was right and the screen did not consume it. A pitch claiming to be
   * one side's still drew and offered the opponent's markers once they had placements.
   */
  it('shows the viewer only the side they may edit', () => {
    const shown = squadMatch.players.filter((row) =>
      row.squadId !== null && editableTeams(squadMatch, 'h1').includes(row.squadId === HOME ? 'a' : 'b'));
    expect(shown.map((row) => row.id)).toEqual(['h1', 'h2']);
  });

  /**
   * A squad brings who it brings, and the server's balance check does not apply to fixed sides —
   * so an uneven squad lineup must not disable Save and tell a controller to rebalance teams they
   * cannot move a player between.
   */
  it('needs both sides before balance is a rule at all', () => {
    expect(editableTeams(squadMatch, 'h1')).toHaveLength(1);
    expect(editableTeams({ ...squadMatch, awaySquad: null }, 'h1')).toHaveLength(2);
  });
});

describe('the viewer’s own view choice', () => {
  const base = {
    squad: { id: HOME, name: 'Home FC' },
    awaySquad: { id: AWAY, name: 'Away FC' },
    players: [
      player({ id: 'h1', squadId: HOME, userId: 'h1', lineupSlot: placed }),
      player({ id: 'a1', squadId: AWAY, userId: 'a1', lineupSlot: placed }),
    ],
  };
  const withView = (mode: 'both' | 'ours', visibleAway = true) => ({
    ...base,
    viewer: { canRespondForAwaySquad: false, lineupView: { mode, visibleHome: true, visibleAway } },
  });

  it('shows one side when the reader has chosen theirs, even though both are visible', () => {
    expect(lineupView(withView('ours'), 'h1')).toBe('own-side-only');
  });

  it('shows both when that is the choice', () => {
    expect(lineupView(withView('both'), 'h1')).toBe('both-sides');
  });

  const shared = (homeShares: boolean, awayShares: boolean) =>
    ({ homeSharesLineup: homeShares, awaySharesLineup: awayShares });

  /**
   * **The choice follows the opponent's permission, not what the reader currently sees.** The
   * first predicate read effective visibility, which the server narrows with the reader's own
   * preference — so it could not tell a private opponent from a reader who chose not to look.
   */
  it('offers the choice to a reader whose opponent shares, and withholds it when they do not', () => {
    const home = { ...base, viewer: { viewerSquadId: HOME } };
    expect(canChooseLineupView({ ...home, squadMatchSettings: shared(true, true) })).toBe(true);
    expect(canChooseLineupView({ ...home, squadMatchSettings: shared(true, false) })).toBe(false);

    const away = { ...base, viewer: { viewerSquadId: AWAY } };
    expect(canChooseLineupView({ ...away, squadMatchSettings: shared(true, true) })).toBe(true);
    expect(canChooseLineupView({ ...away, squadMatchSettings: shared(false, true) })).toBe(false);
  });

  /** Only the *opponent's* flag matters: a reader hiding their own lineup still chooses freely. */
  it.each([
    { chair: 'home', viewerSquadId: HOME, settings: shared(false, true) },
    { chair: 'away', viewerSquadId: AWAY, settings: shared(true, false) },
  ])('ignores the $chair reader own sharing flag', ({ viewerSquadId, settings }) => {
    expect(canChooseLineupView({
      ...base,
      viewer: { viewerSquadId },
      squadMatchSettings: settings,
    })).toBe(true);
  });

  /** Owner: an absent button read as a missing feature. A side always sees it, greyed with the reason. */
  it('shows the toggle disabled with the reason when the opponent is private, from both chairs', () => {
    expect(lineupViewToggle({ ...base, viewer: { viewerSquadId: HOME }, squadMatchSettings: shared(true, false) }))
      .toEqual({ kind: 'unavailable', reason: 'Away FC keeps its lineup private' });
    expect(lineupViewToggle({ ...base, viewer: { viewerSquadId: AWAY }, squadMatchSettings: shared(false, true) }))
      .toEqual({ kind: 'unavailable', reason: 'Home FC keeps its lineup private' });
    expect(lineupViewToggle({ ...base, viewer: { viewerSquadId: AWAY }, squadMatchSettings: shared(true, false) }))
      .toEqual({ kind: 'available' });
    expect(lineupViewToggle({ ...base, viewer: { viewerSquadId: null }, squadMatchSettings: shared(true, true) }))
      .toEqual({ kind: 'hidden' });
    expect(lineupViewToggle({ ...base, viewer: { viewerSquadId: HOME } })).toEqual({ kind: 'hidden' });
  });

  it('offers no choice to an onlooker or on a legacy match', () => {
    expect(canChooseLineupView({ ...base, viewer: { viewerSquadId: null }, squadMatchSettings: shared(true, true) }))
      .toBe(false);
    expect(canChooseLineupView({ ...base, viewer: { viewerSquadId: HOME } })).toBe(false);
  });

  /**
   * A saved "ours" preference must not strand the reader. The server returns that preference on
   * every later read, which is exactly the state the first version hid the control in.
   */
  it('keeps the choice after a persisted ours preference, from both chairs', () => {
    for (const viewerSquadId of [HOME, AWAY]) {
      const view = resolveSquadLineupView({ homeSquadId: HOME, awaySquadId: AWAY,
        viewerSquadId, homeShares: true, awayShares: true, accountMode: 'ours' });
      const match = { ...base, viewer: { viewerSquadId, lineupView: view }, squadMatchSettings: shared(true, true) };
      expect(lineupView(match, null)).toBe('own-side-only');
      expect(canChooseLineupView(match)).toBe(true);
    }
  });

  /** And never promises a private opponent's view, whichever mode the reader asked for. */
  it('offers no route to a private opponent in either mode', () => {
    for (const overrideMode of ['both', 'ours'] as const) {
      const view = resolveSquadLineupView({ homeSquadId: HOME, awaySquadId: AWAY,
        viewerSquadId: HOME, homeShares: true, awayShares: false, overrideMode });
      expect(view.visibleAway).toBe(false);
      expect(canChooseLineupView({ ...base, viewer: { viewerSquadId: HOME, lineupView: view }, squadMatchSettings: shared(true, false) }))
        .toBe(false);
    }
  });

  /*
    **Codex New's two defect witnesses, inverted on closure as its review asked.** They were
    `it.fails`: choosing ours hid the opposite side even when both squads shared. The one change to
    the fixture is that the match now carries the `squadMatchSettings` the real payload carries —
    the same sharing the resolver was given — because the corrected predicate reads the opponent's
    permission from there rather than inferring it from what the reader sees.
  */
  it.each([HOME, AWAY])('can return from ours to both when both squads share: %s', viewerSquadId => {
    const view = resolveSquadLineupView({ homeSquadId: HOME, awaySquadId: AWAY,
      viewerSquadId, homeShares: true, awayShares: true, overrideMode: 'ours' });
    expect(view.mode).toBe('ours');
    expect(canChooseLineupView({
      ...base,
      viewer: { viewerSquadId, lineupView: view },
      squadMatchSettings: { homeSharesLineup: true, awaySharesLineup: true },
    })).toBe(true);
  });
});
