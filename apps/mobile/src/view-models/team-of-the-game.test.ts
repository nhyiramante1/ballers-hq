import { describe, expect, it } from 'vitest';
import { gameTeamFixture } from '@/screen-tests/fixtures/team-of-the-game';
import { teamOfTheGame } from './team-of-the-game';

describe('Team of the Game selection and formation', () => {
  it.each(Array.from({ length: 21 }, (_, i) => i + 2))('selects the top half rounded up from %i rated players without mutating input', async count => {
    const match = await gameTeamFixture(count);
    const before = JSON.stringify(match);
    const team = teamOfTheGame(match)!;
    expect(team.players).toHaveLength(Math.ceil(count / 2));
    expect(team.players.map(entry => entry.player.id)).toEqual(match.players.slice(0, Math.ceil(count / 2)).map(p => p.id));
    expect(team.rows.flatMap(row => row.players)).toHaveLength(team.players.length);
    expect(team.rows.every(row => row.players.length <= 3)).toBe(true);
    expect(JSON.stringify(match)).toBe(before);
  });
  it('breaks equal ranks by name then stable id, not private scores or payload order', async () => {
    const match = await gameTeamFixture(4);
    match.dayRanking = match.dayRanking!.map((row, i) => ({ ...row, rank: i === 3 ? 4 : 1,
      displayName: ['Zed', 'Alex', 'Alex', 'Last'][i]!, hidden: i === 1, score: i === 1 ? null : row.score })).reverse();
    const team = teamOfTheGame(match)!;
    expect(team.players.map(entry => entry.player.id)).toEqual(['player-1', 'player-2']);
    expect(team.players[0]!.score).toBeNull();
  });
  it('withholds even the hidden viewer score, excludes unranked rows from selection and denominator', async () => {
    const match = await gameTeamFixture(5);
    match.dayRanking![0] = { ...match.dayRanking![0]!, hidden: true, score: 9.9 };
    match.dayRanking![4] = { ...match.dayRanking![4]!, rank: null, score: null };
    const team = teamOfTheGame(match)!;
    expect(team.ratedCount).toBe(4);
    expect(team.players).toHaveLength(2);
    expect(team.players[0]!.score).toBeNull();
  });
  it('keeps played positions, falls back to preference, and fills undeclared formation gaps', async () => {
    const match = await gameTeamFixture(6);
    match.players[1] = { ...match.players[1]!, lineupSlot: null, team: null, preferredPositions: ['def'] };
    match.players[2] = { ...match.players[2]!, lineupSlot: null, team: null, preferredPositions: [] };
    const team = teamOfTheGame(match)!;
    expect(team.players.map(entry => entry.position)).toEqual(['gk', 'def', 'mid']);
    expect(team.rows.map(row => row.position)).toEqual(['mid', 'def', 'gk']);
  });
  it('supports a crowded line without inventing a keeper or moving played roles', async () => {
    const match = await gameTeamFixture(22);
    for (const player of match.players) player.lineupSlot = { position: 'fwd', ordinal: 1 };
    const team = teamOfTheGame(match)!;
    expect(team.rows.map(row => row.players.length)).toEqual([3, 3, 3, 2]);
    expect(team.players.every(entry => entry.position === 'fwd')).toBe(true);
  });
  it('hides before actual reveal, on non-results and below two rated players', async () => {
    const match = await gameTeamFixture();
    for (const ratingsRevealedAt of [null, 'invalid', new Date(Date.now() + 60000).toISOString()])
      expect(teamOfTheGame({ ...match, ratingsRevealedAt })).toBeNull();
    for (const status of ['live', 'cancelled', 'locked'] as const) expect(teamOfTheGame({ ...match, status })).toBeNull();
    expect(teamOfTheGame({ ...match, notPlayedAt: match.kickoffAt })).toBeNull();
    expect(teamOfTheGame({ ...match, attendanceUnrecorded: true })).toBeNull();
    for (const dayRanking of [undefined, null, [], match.dayRanking!.slice(0, 1)]) expect(teamOfTheGame({ ...match, dayRanking })).toBeNull();
    expect(teamOfTheGame({ ...match, players: [] })).toBeNull();
  });
});
