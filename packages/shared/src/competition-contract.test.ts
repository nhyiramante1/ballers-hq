import { describe, expect, it } from 'vitest';
import {
  competitionDetailSchema,
  competitionEntrySchema,
  competitionFixtureSchema,
  createCompetitionInput,
  routes,
} from './contract';

const uuid = (number: number) => `00000000-0000-4000-8000-${number.toString().padStart(12, '0')}`;

describe('competition contract', () => {
  it('defaults a missing entry crest to initials and preserves a complete crest', () => {
    const entry = { squadId: uuid(1), squadName: 'Riverside FC', seed: 1, status: 'accepted' };
    expect(competitionEntrySchema.parse(entry)).toEqual({ ...entry, crest: null });
    const crest = { id: 'lion', primary: 'crimson', secondary: 'gold' } as const;
    expect(competitionEntrySchema.parse({ ...entry, crest }).crest).toEqual(crest);
  });

  it('enforces format limits and unique squads', () => {
    expect(createCompetitionInput.safeParse({ name: 'League', format: 'league', squadIds: [uuid(1), uuid(2)] }).success).toBe(false);
    expect(createCompetitionInput.safeParse({ name: 'Cup', format: 'knockout', squadIds: [uuid(1), uuid(2), uuid(3), uuid(4)] }).success).toBe(true);
    expect(createCompetitionInput.safeParse({ name: 'Cup', format: 'knockout', squadIds: [uuid(1), uuid(1), uuid(2), uuid(3)] }).success).toBe(false);
  });

  it('rejects tiebreak winners outside the tie or on a non-draw', () => {
    const base = {
      matchId: uuid(10), slug: 'tie', round: 1, homeSquadId: uuid(1), awaySquadId: uuid(2),
      kickoffAt: '2026-09-01T12:00:00.000Z', venueName: 'Pitch', counted: true,
      result: {
        status: 'final', reportClosesAt: '2026-09-01T12:00:00.000Z', revision: 1,
        outcome: 'home_win', forfeitedSide: null, homeScore: 1, awayScore: 0,
        reportedAt: '2026-09-01T12:00:00.000Z', challengeClosesAt: '2026-09-04T12:00:00.000Z',
      },
    };
    expect(competitionFixtureSchema.safeParse({ ...base, tiebreakWinnerSquadId: uuid(1) }).success).toBe(false);
    expect(competitionFixtureSchema.safeParse({ ...base, result: { ...base.result, outcome: 'draw' }, tiebreakWinnerSquadId: uuid(3) }).success).toBe(false);
  });

  it('publishes the C2-compatible endpoint names and parses detail', () => {
    expect(routes.competition(uuid(1))).toContain(uuid(1));
    expect(routes.respondCompetitionEntry(uuid(1), uuid(2))).toContain(`/entries/${uuid(2)}`);
    expect(competitionDetailSchema.safeParse({
      competition: { id: uuid(1), name: 'League', format: 'league', status: 'inviting', entries: [] },
      fixtures: [], viewer: { isOrganizer: true }, table: [],
    }).success).toBe(true);
    expect(competitionDetailSchema.safeParse({
      competition: { id: uuid(1), name: 'League', format: 'league', status: 'inviting', entries: [] },
      fixtures: [], table: [],
    }).success).toBe(false);
    expect(competitionDetailSchema.safeParse({
      competition: { id: uuid(1), name: 'League', format: 'league', status: 'cancelled', entries: [] },
      fixtures: [], viewer: { isOrganizer: true }, table: [],
    }).success).toBe(true);
  });
});
