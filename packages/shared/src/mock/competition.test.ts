import { describe, expect, it } from 'vitest';
import { competitionDetailSchema, competitionSchema } from '../contract';
import { createMockApi } from './index';
import { createReviewFixtureState } from './fixtures';

describe('competition mock', () => {
  it('makes both representative formats reachable in the review world', async () => {
    const state = createReviewFixtureState(new Date('2026-09-26T12:00:00.000Z'));
    const api = createMockApi(state);
    const competitions = await api.listCompetitions!();
    expect(competitions).toHaveLength(3);
    expect(competitions.map(competition => competition.progress)).toEqual([
      { completed: 6, total: 15 },
      { completed: 4, total: 7 },
      { completed: 8, total: 15 },
    ]);
    competitions.forEach(competition => expect(competitionSchema.parse(competition)).toEqual(competition));

    const league = await api.getCompetition!(competitions.find(row => row.format === 'league')!.id);
    expect(competitionDetailSchema.parse(league)).toEqual(league);
    expect(league.viewer).toEqual({ isOrganizer: true });
    expect(league.competition.entries).toHaveLength(6);
    expect(league.competition.entries.slice(0, 5).map(entry => entry.crest))
      .toEqual(state.squads.slice(0, 5).map(squad => squad.crest));
    expect(league.fixtures).toHaveLength(6);
    expect(league.fixtures.filter(row => row.result?.outcome === 'draw')).toHaveLength(1);
    expect(league.fixtures.filter(row => row.result?.forfeitedSide !== null)).toHaveLength(1);
    expect(league.table?.every(row => row.played === 2)).toBe(true);

    const cup = await api.getCompetition!(competitions.find(row => row.format === 'knockout')!.id);
    expect(cup.competition.entries).toHaveLength(8);
    expect(cup.bracket?.map(round => round.name)).toEqual(['Quarter-finals', 'Semi-finals', 'Final']);
    expect(cup.bracket?.[0]?.ties.every(tie => tie.winnerSquadId !== null)).toBe(true);
    expect(cup.bracket?.[1]?.ties.every(tie => tie.matchId !== null)).toBe(true);
    const largeCup = await api.getCompetition!(competitions.find(row => row.name === 'Sixteen Squad Cup')!.id);
    expect(largeCup.competition.entries).toHaveLength(16);
    expect(largeCup.bracket?.map(round => round.name)).toEqual(['Round of 16', 'Quarter-finals', 'Semi-finals', 'Final']);
    expect(largeCup.bracket?.[0]?.ties.every(tie => tie.winnerSquadId !== null)).toBe(true);
    expect(largeCup.bracket?.[1]?.ties.every(tie => tie.matchId !== null && tie.winnerSquadId === null)).toBe(true);
  });

  it('projects organiser capability from the current viewer instead of competition visibility', async () => {
    const state = createReviewFixtureState(new Date('2026-09-26T12:00:00.000Z'));
    const competition = state.competitions?.[0];
    if (!competition) throw new Error('Review state needs a competition');
    competition.organizerUserId = state.players.find(player => player.id !== state.currentUserId)!.id;

    const detail = await createMockApi(state).getCompetition!(competition.competition.id);

    expect(detail.viewer).toEqual({ isOrganizer: false });
  });

  it('cancels a competition and drops its unplayed fixtures when an entered squad is archived', async () => {
    const state = createReviewFixtureState(new Date('2026-09-26T12:00:00.000Z'));
    const competition = state.competitions?.[0];
    if (!competition) throw new Error('Review state needs a competition');
    const squad = state.squads.find(candidate => candidate.id === competition.competition.entries[0]!.squadId)!;
    state.currentUserId = squad.createdBy;
    const api = createMockApi(state);
    await api.archiveSquad(squad.id);
    const detail = await api.getCompetition!(competition.competition.id);
    expect(detail.competition.status).toBe('cancelled');
    expect(detail.fixtures.every(fixture => fixture.result !== null)).toBe(true);
  });

  it('creates, answers and schedules a league through the C2-shaped methods', async () => {
    const state = createReviewFixtureState(new Date('2026-09-26T12:00:00.000Z'));
    const selected = state.squads.slice(0, 3);
    for (const squad of selected) {
      if (!squad.memberIds.includes(state.currentUserId)) squad.memberIds.push(state.currentUserId);
      squad.memberRoles = { ...squad.memberRoles, [state.currentUserId]: 'manager' };
    }
    state.players.find(player => player.id === state.currentUserId)!.appMode = 'organizing';
    const api = createMockApi(state);
    let detail = await api.createCompetition!({
      name: 'Review League', format: 'league', squadIds: selected.map(squad => squad.id),
    });
    expect(detail.competition.progress).toEqual({ completed: 0, total: 0 });
    expect(detail.competition.entries.map(entry => entry.crest)).toEqual(selected.map(squad => squad.crest));
    for (const [index, squad] of selected.entries()) {
      detail = await api.respondCompetitionEntry!(detail.competition.id, squad.id, { accept: true });
      expect(detail.competition.progress).toEqual({
        completed: 0,
        total: (index + 1) * index / 2,
      });
    }
    const enteredSquadVenue = await api.createSquadVenue(selected[0]!.id, {
      name: 'League Ground', lat: 41, lng: -84, source: 'pin',
    });
    detail = await api.scheduleCompetitionRound!(detail.competition.id, {
      round: 1,
      fixtures: Array.from({ length: 1 }, () => ({
        kickoffAt: '2026-10-01T18:00:00.000Z', venueId: enteredSquadVenue.id,
      })),
    });
    expect(detail.competition.status).toBe('scheduled');
    expect(detail.competition.progress).toEqual({ completed: 0, total: 3 });
    expect(detail.fixtures).toHaveLength(1);
    expect((await api.getCompetition!(detail.competition.id)).competition.progress)
      .toEqual({ completed: 0, total: 3 });
    expect((await api.listCompetitions!()).find(row => row.id === detail.competition.id)?.progress)
      .toEqual({ completed: 0, total: 3 });
    const scheduledMatch = (await api.listMatches()).find(match => match.id === detail.fixtures[0]!.matchId);
    expect(scheduledMatch).toMatchObject({
      id: detail.fixtures[0]!.matchId,
      status: 'filling',
      squad: { id: detail.fixtures[0]!.homeSquadId },
      awaySquad: { id: detail.fixtures[0]!.awaySquadId },
      kickoffAt: detail.fixtures[0]!.kickoffAt,
      venue: { name: detail.fixtures[0]!.venueName },
    });
    expect(await api.getMatch(detail.fixtures[0]!.matchId)).toMatchObject({
      homeSquadResponse: { status: 'accepted' },
      opponentResponse: { status: 'accepted' },
    });
  });

  it('cancels an organiser-owned competition on account deletion instead of handing off one fixture', async () => {
    const state = createReviewFixtureState(new Date('2026-09-26T12:00:00.000Z'));
    const selected = state.squads.slice(0, 3);
    for (const squad of selected) {
      if (!squad.memberIds.includes(state.currentUserId)) squad.memberIds.push(state.currentUserId);
      squad.memberRoles = { ...squad.memberRoles, [state.currentUserId]: 'manager' };
    }
    const api = createMockApi(state);
    let detail = await api.createCompetition!({
      name: 'Deletion League', format: 'league', squadIds: selected.map(squad => squad.id),
    });
    for (const squad of selected) {
      detail = await api.respondCompetitionEntry!(detail.competition.id, squad.id, { accept: true });
    }
    detail = await api.scheduleCompetitionRound!(detail.competition.id, {
      round: 1,
      fixtures: [{ kickoffAt: '2026-10-01T18:00:00.000Z', venueId: (await api.listVenues())[0]!.id }],
    });
    const fixture = detail.fixtures[0]!;

    const outcome = await api.deleteAccount({ organizerFixtures: [{
      matchId: fixture.matchId, action: 'handover', squadId: fixture.homeSquadId,
    }] });
    const after = await api.getCompetition!(detail.competition.id);

    expect(outcome.transferred.map(({ matchId }) => matchId)).not.toContain(fixture.matchId);
    expect(outcome.cancelled.map(({ matchId }) => matchId)).toContain(fixture.matchId);
    expect(after.competition.status).toBe('cancelled');
    expect(after.fixtures).toEqual([]);
  });

  it('resolves only a counted knockout draw with an explicit side', async () => {
    const api = createMockApi(createReviewFixtureState(new Date('2026-09-26T12:00:00.000Z')));
    const cup = (await Promise.all((await api.listCompetitions!()).map(row => api.getCompetition!(row.id))))
      .find(detail => detail.competition.format === 'knockout')!;
    const draw = cup.fixtures.find(fixture => fixture.result?.outcome === 'draw')!;
    const resolved = await api.setCompetitionTiebreak!(draw.matchId, { winnerSquadId: draw.homeSquadId });
    expect(resolved.fixtures.find(fixture => fixture.matchId === draw.matchId)?.tiebreakWinnerSquadId)
      .toBe(draw.homeSquadId);
    const win = cup.fixtures.find(fixture => fixture.result?.outcome === 'home_win')!;
    await expect(api.setCompetitionTiebreak!(win.matchId, { winnerSquadId: win.homeSquadId }))
      .rejects.toMatchObject({ code: 'validation_failed' });
  });
});

/**
 * Owner's device pass, 2026-09-27: "Open match" on every Campus Cup tie answered "Match not found",
 * because the demo kept its competition fixtures only inside the competition. App Review uses the demo.
 */
describe('demo competition fixtures open as matches', () => {
  it('opens every seeded competition fixture, with its result', async () => {
    const state = createReviewFixtureState(new Date('2026-10-01T12:00:00.000Z'));
    const api = createMockApi(state);
    const competitions = await api.listCompetitions();
    let opened = 0;
    for (const competition of competitions) {
      const detail = await api.getCompetition(competition.id);
      for (const fixture of detail.fixtures) {
        const match = await api.getMatch(fixture.matchId);
        expect(match.id).toBe(fixture.matchId);
        expect(match.result?.outcome ?? null).toBe(fixture.result?.outcome ?? null);
        expect((await api.getMatchBySlug(match.slug)).id).toBe(fixture.matchId);
        opened += 1;
      }
    }
    expect(opened).toBeGreaterThan(0);
  });

  it('opens a seeded fixture without changing the demo projections it was kept out of', async () => {
    const state = createReviewFixtureState(new Date('2026-10-01T12:00:00.000Z'));
    const row = state.competitions![0]!;
    const fixture = row.fixtures.find(candidate =>
      state.squads.some(squad => squad.id === candidate.homeSquadId) &&
      state.squads.some(squad => squad.id === candidate.awaySquadId))!;
    const home = state.squads.find(squad => squad.id === fixture.homeSquadId)!;
    if (!home.memberIds.includes(state.currentUserId)) home.memberIds.push(state.currentUserId);
    const api = createMockApi(state);
    const before = (await api.listMySquads()).find(squad => squad.id === home.id)!.resultRecord;

    await api.getMatch(fixture.matchId);

    expect((await api.listMySquads()).find(squad => squad.id === home.id)!.resultRecord).toEqual(before);
  });

  it.each(['home', 'away'] as const)(
    'preserves the competition organiser when a %s squad member opens a seeded fixture',
    async (chair) => {
      const state = createReviewFixtureState(new Date('2026-10-01T12:00:00.000Z'));
      const row = state.competitions![0]!;
      const fixture = row.fixtures.find(candidate =>
        state.squads.some(squad => squad.id === candidate.homeSquadId) &&
        state.squads.some(squad => squad.id === candidate.awaySquadId))!;
      const representedSquadId = chair === 'home' ? fixture.homeSquadId : fixture.awaySquadId;
      const representedSquad = state.squads.find(squad => squad.id === representedSquadId)!;
      if (!representedSquad.memberIds.includes(state.currentUserId)) {
        representedSquad.memberIds.push(state.currentUserId);
      }
      row.organizerUserId = state.players.find(player => player.id !== state.currentUserId)!.id;

      const match = await createMockApi(state).getMatch(fixture.matchId, representedSquadId);

      expect(match).toMatchObject({
        organizerId: row.organizerUserId,
        hostId: row.organizerUserId,
        viewer: { isOrganizer: false, isHost: false, viewerSquadId: representedSquadId },
      });
    },
  );
});
