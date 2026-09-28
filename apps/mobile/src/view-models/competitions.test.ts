import type { CompetitionDetail, CompetitionFixture } from '@campus-ball/shared/contract';
import { createMockApi, createReviewFixtureState } from '@campus-ball/shared/mock';
import { describe, expect, it } from 'vitest';

import {
  cancelledNotice,
  competitionIsOpen,
  canManageCompetition,
  COMPETITION_MATCH_DURATION_MIN,
  competitionStatusLabel,
  competitionStatusProgress,
  competitionSubtitle,
  createCompetitionProblem,
  fixtureResultNote,
  fixtureScore,
  fixturesByDay,
  fixturesByRound,
  roundsForList,
  squadCrestFor,
  kickoffLabel,
  knockoutNextStep,
  nextRoundToSchedule,
  roundDraftsReady,
  roundKickoffs,
  roundSlots,
  STAGGER_CHOICES,
  tieNeedsWinner,
  togglePitch,
} from './competitions';

async function demo(format: 'league' | 'knockout'): Promise<CompetitionDetail> {
  // The review world is the demo's: a six-squad league two rounds in and an eight-squad knockout.
  const api = createMockApi(createReviewFixtureState(new Date('2026-09-26T12:00:00.000Z')));
  const found = (await api.listCompetitions!()).find((competition) => competition.format === format);
  if (!found) throw new Error(`the demo has no ${format}`);
  return api.getCompetition!(found.id);
}

function fixture(overrides: Partial<CompetitionFixture> = {}): CompetitionFixture {
  return {
    matchId: '00000000-0000-4000-8000-0000000000f1',
    slug: 'f1',
    round: 1,
    homeSquadId: '00000000-0000-4000-8000-0000000000a1',
    awaySquadId: '00000000-0000-4000-8000-0000000000a2',
    kickoffAt: '2026-10-03T18:00:00.000Z',
    venueName: 'Phi Chi Field',
    result: null,
    counted: false,
    tiebreakWinnerSquadId: null,
    ...overrides,
  };
}

function drawn(counted: boolean): CompetitionFixture['result'] {
  return {
    status: counted ? 'final' : 'pending',
    reportClosesAt: '2026-10-04T18:00:00.000Z',
    revision: 1,
    outcome: 'draw',
    forfeitedSide: null,
    homeScore: 1,
    awayScore: 1,
    reportedAt: '2026-10-03T20:00:00.000Z',
    challengeClosesAt: '2026-10-04T20:00:00.000Z',
  } as CompetitionFixture['result'];
}

describe('competition authority', () => {
  it('uses explicit competition ownership instead of account mode for organiser controls', async () => {
    const detail = await demo('league');
    const participant = { ...detail, viewer: { isOrganizer: false } } as CompetitionDetail & { viewer: { isOrganizer: boolean } };
    const organizer = { ...detail, viewer: { isOrganizer: true } } as CompetitionDetail & { viewer: { isOrganizer: boolean } };
    expect(canManageCompetition(participant, 'organizing')).toBe(false);
    expect(canManageCompetition(organizer, 'playing')).toBe(true);
  });

  it('falls back to the account mode only when the server sends no viewer ownership', async () => {
    // C2 is merged, so the demo detail carries the server's answer; the fallback is for a detail without it.
    const detail = await demo('league');
    expect((detail as { viewer?: unknown }).viewer).toBeDefined();
    const { viewer: _viewer, ...withoutViewer } = detail as CompetitionDetail & { viewer?: unknown };
    expect(canManageCompetition(withoutViewer as CompetitionDetail, 'organizing')).toBe(true);
    expect(canManageCompetition(withoutViewer as CompetitionDetail, 'playing')).toBe(false);
  });
});

describe('competition words', () => {
  it('names each status the way an organiser would say it', () => {
    expect(competitionStatusLabel('inviting')).toBe('Waiting on squads');
    expect(competitionStatusLabel('in_play')).toBe('In play');
    expect(competitionStatusLabel('cancelled')).toBe('Cancelled');
  });

  it('adds confirmed progress to an in-play pill and falls back for an older server', async () => {
    const detail = await demo('knockout');
    expect(competitionStatusProgress(detail.competition)).toBe('In play · 4/7');
    const { progress: _progress, ...withoutProgress } = detail.competition;
    expect(competitionStatusProgress(withoutProgress)).toBe('In play');
  });

  /** C2: a squad removed or leaving cancels the competition — nothing left to schedule or settle. */
  it('closes a cancelled competition: no next round, and it says why', async () => {
    const detail = await demo('league');
    expect(nextRoundToSchedule(detail)).not.toBeNull();
    const cancelled = { ...detail, competition: { ...detail.competition, status: 'cancelled' as const } };
    expect(competitionIsOpen(cancelled.competition)).toBe(false);
    expect(nextRoundToSchedule(cancelled)).toBeNull();
    expect(cancelledNotice(cancelled.competition)).toMatch(/cancelled/);
    expect(cancelledNotice(detail.competition)).toBeNull();
    expect(competitionIsOpen(detail.competition)).toBe(true);
  });

  it('does not count declined squads as part of the competition', async () => {
    const detail = await demo('league');
    const declined = {
      ...detail.competition,
      entries: detail.competition.entries.map((entry, index) => index === 0 ? { ...entry, status: 'declined' as const } : entry),
    };
    expect(competitionSubtitle(detail.competition)).toBe(`League · ${detail.competition.entries.length} squads`);
    expect(competitionSubtitle(declined)).toBe(`League · ${detail.competition.entries.length - 1} squads`);
  });
});

describe('creating a competition', () => {
  it('asks for a name first, then the squads the format needs', () => {
    expect(createCompetitionProblem(' ', 'league', 4)).toBe('Give it a name.');
    expect(createCompetitionProblem('Autumn', 'league', 2)).toBe('Add 1 more squad — a league needs at least 3.');
    expect(createCompetitionProblem('Cup', 'knockout', 3)).toBe('Add 1 more squad — a knockout needs at least 4.');
    expect(createCompetitionProblem('Cup', 'knockout', 17)).toBe('A knockout takes at most 16 squads.');
    expect(createCompetitionProblem('Autumn', 'league', 3)).toBeNull();
  });
});

describe('the next round to schedule', () => {
  it('offers the demo league’s first unscheduled round with its pairings', async () => {
    const detail = await demo('league');
    const next = nextRoundToSchedule(detail);
    expect(next).not.toBeNull();
    expect(detail.fixtures.some((existing) => existing.round === next!.round)).toBe(false);
    expect(next!.pairings.length).toBe(detail.competition.entries.length / 2);
    expect(next!.pairings.every((pairing) => pairing.homeName !== 'Squad' && pairing.awayName !== 'Squad')).toBe(true);
  });

  it('offers nothing while any squad has not answered', async () => {
    const detail = await demo('league');
    const waiting = {
      ...detail,
      competition: {
        ...detail.competition,
        entries: detail.competition.entries.map((entry, index) => index === 0 ? { ...entry, status: 'invited' as const } : entry),
      },
    };
    expect(nextRoundToSchedule(waiting)).toBeNull();
  });

  it('takes a knockout’s pairings from the bracket: both sides known, no fixture yet', async () => {
    const detail = await demo('knockout');
    const bracket = [{
      round: 9,
      name: 'Final',
      ties: [{
        home: { squadId: detail.competition.entries[0]!.squadId, squadName: 'First', seed: 1 },
        away: { squadId: detail.competition.entries[1]!.squadId, squadName: 'Second', seed: 2 },
        matchId: null,
        winnerSquadId: null,
      }],
    }];
    expect(nextRoundToSchedule({ ...detail, bracket })).toEqual({
      round: 9,
      name: 'Final',
      pairings: [{
        homeSquadId: detail.competition.entries[0]!.squadId,
        awaySquadId: detail.competition.entries[1]!.squadId,
        homeName: 'First',
        awayName: 'Second',
      }],
    });
    expect(nextRoundToSchedule({ ...detail, bracket: [{ ...bracket[0]!, ties: [{ ...bracket[0]!.ties[0]!, matchId: 'x' }] }] }))
      .toBeNull();
  });

  it('says which knockout results the organiser is waiting on', async () => {
    const detail = await demo('knockout');
    expect(nextRoundToSchedule(detail)).toBeNull();
    expect(knockoutNextStep(detail)).toBe('Waiting on semi-final results');
  });

  it('names the next knockout round once its sides can be scheduled', async () => {
    const detail = await demo('knockout');
    const entries = detail.competition.entries.filter((entry) => entry.status === 'accepted');
    const bracket = detail.bracket!.map((round, index, rounds) => index !== rounds.length - 1 ? round : ({
      ...round,
      ties: [{
        ...round.ties[0]!,
        home: { squadId: entries[0]!.squadId, squadName: entries[0]!.squadName, seed: entries[0]!.seed },
        away: { squadId: entries[1]!.squadId, squadName: entries[1]!.squadName, seed: entries[1]!.seed },
      }],
    }));
    const ready = { ...detail, bracket };

    expect(nextRoundToSchedule(ready)?.name).toBe('Final');
    expect(knockoutNextStep(ready)).toBe('Schedule the final');
  });

  it('offers no knockout next step once the competition is closed', async () => {
    const detail = await demo('knockout');
    expect(knockoutNextStep({
      ...detail,
      competition: { ...detail.competition, status: 'finished' },
    })).toBeNull();
  });
});

describe('fixtures and results', () => {
  it('groups fixtures by round, earliest kickoff first', () => {
    const late = fixture({ matchId: 'b', round: 2, kickoffAt: '2026-10-10T20:00:00.000Z' });
    const early = fixture({ matchId: 'a', round: 2, kickoffAt: '2026-10-10T18:00:00.000Z' });
    const first = fixture({ matchId: 'c', round: 1 });
    expect(fixturesByRound([late, first, early]).map(({ round, fixtures }) => [round, fixtures.map((f) => f.matchId)]))
      .toEqual([[1, ['c']], [2, ['a', 'b']]]);
  });

  it('asks for a winner only on a counted, level knockout tie nobody has resolved', () => {
    const level = fixture({ result: drawn(true), counted: true });
    expect(tieNeedsWinner('knockout', level)).toBe(true);
    expect(tieNeedsWinner('league', level)).toBe(false);
    expect(tieNeedsWinner('knockout', { ...level, counted: false, result: drawn(false) })).toBe(false);
    expect(tieNeedsWinner('knockout', { ...level, tiebreakWinnerSquadId: level.homeSquadId })).toBe(false);
  });

  it('says what the score line stands for', () => {
    expect(fixtureScore(fixture())).toBe('Not played yet');
    expect(fixtureScore(fixture({ result: drawn(true), counted: true }))).toBe('1–1');
    expect(fixtureScore(fixture({ result: { ...drawn(true)!, outcome: 'home_win', forfeitedSide: 'away' } }))).toBe('Forfeit');
    expect(fixtureResultNote(fixture({ result: drawn(false) }))).toBe('Waiting to be confirmed');
    expect(fixtureResultNote(fixture({ result: drawn(true), counted: true }))).toBeNull();
    const names = { home: 'Lakeshore FC', away: 'Eastside United' };
    const forfeit = (side: 'home' | 'away' | 'both') =>
      fixture({ result: { ...drawn(true)!, outcome: 'away_win', forfeitedSide: side }, counted: true });
    expect(fixtureResultNote(forfeit('home'), names)).toBe('Lakeshore FC forfeited');
    expect(fixtureResultNote(forfeit('away'), names)).toBe('Eastside United forfeited');
    expect(fixtureResultNote(forfeit('both'), names)).toBe('Both squads forfeited');
  });

  /** Owner, 2026-09-27: a venue can host two or three matches at once, so "Same time" is a real choice. */
  it('offers "Same time" among the fill-in gaps', () => {
    expect(STAGGER_CHOICES.map(({ minutes }) => minutes)).toEqual([0, 90, COMPETITION_MATCH_DURATION_MIN + 30]);
  });

  it('spaces a round’s kickoffs by exactly the chosen gap, including none', () => {
    expect(roundKickoffs('2026-10-03T18:00:00.000Z', 3, 90)).toEqual([
      '2026-10-03T18:00:00.000Z', '2026-10-03T19:30:00.000Z', '2026-10-03T21:00:00.000Z',
    ]);
    expect(new Set(roundKickoffs('2026-10-03T18:00:00.000Z', 3, 0)).size).toBe(1);
  });
});

describe('kickoff labels', () => {
  it('reads times in the app’s zone, whatever zone the phone is in', () => {
    // 20:00 UTC is 4:00 PM in Detroit (EDT) — the picker's zone.
    expect(kickoffLabel('2026-09-27T20:00:00.000Z', 'time', 'America/Detroit')).toMatch(/^4:00\s?PM$/);
    expect(kickoffLabel('2026-09-27T20:00:00.000Z', 'time', 'UTC')).toMatch(/^8:00\s?PM$/);
  });
});

/** Owner, 2026-09-27: same-time kickoffs across several pitches are key for an organiser. */
describe('scheduling a round across pitches', () => {
  const start = '2026-10-03T18:00:00.000Z';

  it('kicks fixtures off together on every chosen pitch, then fills the next slot', () => {
    expect(roundSlots(start, 3, ['a', 'b'], 90)).toEqual([
      { kickoffAt: '2026-10-03T18:00:00.000Z', venueId: 'a' },
      { kickoffAt: '2026-10-03T18:00:00.000Z', venueId: 'b' },
      { kickoffAt: '2026-10-03T19:30:00.000Z', venueId: 'a' },
    ]);
  });

  it('keeps the single-pitch round exactly as before', () => {
    expect(roundSlots(start, 3, ['a'], 90).map((slot) => slot.kickoffAt))
      .toEqual(roundKickoffs(start, 3, 90));
  });

  it('puts every fixture on one venue at once when asked — a big venue hosts several matches', () => {
    const slots = roundSlots(start, 3, ['phi-chi'], 0);
    expect(slots.every((slot) => slot.venueId === 'phi-chi' && slot.kickoffAt === start)).toBe(true);
  });

  it('schedules nothing until a pitch is chosen', () => {
    expect(roundSlots(start, 3, [], 90)).toEqual([]);
  });

  it('adds pitches in the order picked and removes one picked again', () => {
    expect(togglePitch(['a'], 'b')).toEqual(['a', 'b']);
    expect(togglePitch(['a', 'b'], 'a')).toEqual(['b']);
  });
});

/** Owner, 2026-09-27: the organiser picks each fixture's venue and kickoff; the app blocks nothing. */
describe('per-fixture scheduling', () => {
  const at = (hhmm: string) => `2026-10-03T${hhmm}:00.000Z`;

  it('accepts several fixtures on one venue at the same time', () => {
    expect(roundDraftsReady([
      { kickoffAt: at('16:00'), venueId: 'phi-chi' },
      { kickoffAt: at('16:00'), venueId: 'phi-chi' },
      { kickoffAt: at('16:00'), venueId: 'phi-chi' },
    ])).toBe(true);
  });

  it('accepts fixtures on different days and venues', () => {
    expect(roundDraftsReady([
      { kickoffAt: at('16:00'), venueId: 'a' },
      { kickoffAt: '2026-10-10T12:00:00.000Z', venueId: 'b' },
    ])).toBe(true);
  });

  it('waits until every fixture has a venue and a kickoff', () => {
    expect(roundDraftsReady([{ kickoffAt: at('16:00'), venueId: null }])).toBe(false);
    expect(roundDraftsReady([{ kickoffAt: null, venueId: 'a' }])).toBe(false);
    expect(roundDraftsReady([])).toBe(false);
  });
});

/** L4 (owner, 2026-09-27): a fixtures list that reads like a real one. */
describe('the fixtures list', () => {
  const at = (iso: string, played: boolean) => fixture({
    kickoffAt: iso,
    result: played ? drawn(true) : null,
  });

  it('puts rounds still to play first, then played rounds newest first', () => {
    const rounds = [
      { round: 1, fixtures: [at('2026-10-01T18:00:00.000Z', true)] },
      { round: 2, fixtures: [at('2026-10-08T18:00:00.000Z', true)] },
      { round: 3, fixtures: [
        at('2026-10-15T18:00:00.000Z', true),
        at('2026-10-16T18:00:00.000Z', false),
      ] },
      { round: 4, fixtures: [at('2026-10-22T18:00:00.000Z', false)] },
    ];
    expect(roundsForList(rounds).map((round) => round.round)).toEqual([3, 4, 2, 1]);
  });

  it('groups a round by local day in kickoff order', () => {
    const days = fixturesByDay([
      at('2026-10-03T20:00:00.000Z', false),
      at('2026-10-04T05:00:00.000Z', false),
      at('2026-10-04T20:00:00.000Z', false),
    ], 'Pacific/Honolulu');
    expect(days.map((day) => day.fixtures.length)).toEqual([2, 1]);
    expect(days[0]!.fixtures[0]!.kickoffAt).toBe('2026-10-03T20:00:00.000Z');
  });

  it('finds each squad’s crest from its entry, and null for one without', async () => {
    const detail = await demo('league');
    const crested = detail.competition.entries.find((entry) => entry.crest !== null);
    expect(crested && squadCrestFor(detail, crested.squadId)).toEqual(crested?.crest);
    expect(squadCrestFor(detail, 'not-in-this-competition')).toBeNull();
  });
});
