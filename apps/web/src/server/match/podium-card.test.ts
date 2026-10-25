import { describe, expect, it } from 'vitest';
import { MIN_RATERS_TO_APPLY } from '@campus-ball/shared';
import { podiumCardVersion, selectPodiumPlayers, type PodiumCandidate, type PodiumCardData } from './podium-card';
import { MIN_PODIUM_VOTES, PODIUM_VOTE_MINIMUM_RULE, recordedPodiumRule } from './podium-rule';

const candidate = (id: string, dayRating = 8, votes = 0): PodiumCandidate => ({
  id, name: `Player ${id}`, number: 10, colour: 'black', dayRating, currentRating: 73,
  raterCount: MIN_RATERS_TO_APPLY, votes, visible: true,
});

describe('public podium selection', () => {
  it('ranks at most three qualifying performances when no MVP was awarded', () => {
    const selection = selectPodiumPlayers([candidate('a', 7.4), candidate('b', 8.6), candidate('c', 8.2), candidate('d', 6)], false);
    expect(selection.source).toBe('Top rated');
    expect(selection.players.map(player => [player.id, player.rank])).toEqual([['b', 1], ['c', 2], ['a', 3]]);
    expect(selection.players[0]).not.toHaveProperty('votes');
    expect(selection.players[0]).not.toHaveProperty('raterCount');
  });
  it('keeps vote order before adding a higher-rated non-voted player', () => {
    const selection = selectPodiumPlayers([candidate('a', 7.4, 2), candidate('b', 8.6, 1), candidate('c', 9.8)], true);
    expect(selection.source).toBe('MVP vote');
    expect(selection.players.map(player => [player.id, player.rank, player.source])).toEqual([
      ['a', 1, 'MVP vote'], ['b', 2, 'MVP vote'], ['c', 3, 'Top rated'],
    ]);
  });
  it.each([1, 2, 3])('fills the remaining places when the vote names %s players, without duplicates', count => {
    const candidates = [candidate('a', 6, 5), candidate('b', 9.8, count >= 2 ? 3 : 0),
      candidate('c', 9.4, count >= 3 ? 1 : 0), candidate('d', 9.9)];
    const { players } = selectPodiumPlayers(candidates, true);
    expect(players).toHaveLength(3);
    expect(new Set(players.map(player => player.id)).size).toBe(3);
    expect(players.slice(0, count).map(player => player.source)).toEqual(Array(count).fill('MVP vote'));
    expect(players.slice(count).map(player => player.source)).toEqual(Array(3 - count).fill('Top rated'));
    expect(players.map(player => player.id)).toEqual(count === 1 ? ['a', 'd', 'b'] : count === 2 ? ['a', 'b', 'd'] : ['a', 'b', 'c']);
  });
  it('leaves places empty only when the remaining players do not qualify or are not public', () => {
    const winner = candidate('a', 7, 5);
    const low = { ...candidate('b', 10), raterCount: MIN_RATERS_TO_APPLY - 1 };
    const hidden = { ...candidate('c', 10), visible: false };
    expect(selectPodiumPlayers([winner, low, hidden, { ...candidate('d'), dayRating: null }], true).players).toMatchObject([{ id: 'a', source: 'MVP vote' }]);
  });
  it('preserves joint vote places and ranks tied rating fills after, not level with, the MVP', () => {
    expect(selectPodiumPlayers([candidate('a', 7, 3), candidate('b', 9), candidate('c', 9)], true).players.map(player => player.rank)).toEqual([1, 2, 2]);
    expect(selectPodiumPlayers([candidate('a', 7, 3), candidate('b', 6, 3), candidate('c', 9)], true).players.map(player => player.rank)).toEqual([1, 1, 3]);
  });
  it('requires the exact rating threshold, suppresses sub-threshold day scores even on voted winners', () => {
    const low = { ...candidate('a', 9.8, 4), raterCount: MIN_RATERS_TO_APPLY - 1 };
    expect(selectPodiumPlayers([low], false).players).toEqual([]);
    expect(selectPodiumPlayers([low], true).players[0]?.dayRating).toBeNull();
    expect(selectPodiumPlayers([candidate('b')], false).players).toHaveLength(1);
  });
  it('filters private candidates without promoting a vote runner-up to first', () => {
    const hidden = { ...candidate('a', 9, 4), visible: false };
    expect(selectPodiumPlayers([hidden, candidate('b', 8, 2)], true).players).toMatchObject([{ id: 'b', rank: 2 }]);
    expect(selectPodiumPlayers([hidden], false).players).toEqual([]);
  });
  it('preserves joint ranks with deterministic ordering rather than fabricating a tie-break winner', () => {
    expect(selectPodiumPlayers([candidate('b', 8, 2), candidate('a', 7, 2), candidate('c', 9, 1)], true).players
      .map(player => [player.id, player.rank])).toEqual([['a', 1], ['b', 1], ['c', 3]]);
    expect(selectPodiumPlayers([candidate('b'), candidate('a')], false).players.map(player => player.rank)).toEqual([1, 1]);
  });
});

describe('#367 vote-minimum podium, for reveals that recorded it', () => {
  const pick = (candidates: PodiumCandidate[]) => selectPodiumPlayers(candidates, true, PODIUM_VOTE_MINIMUM_RULE);
  it('places nobody by voting on two votes; the podium is decided by day rating', () => {
    expect(MIN_PODIUM_VOTES).toBe(3);
    const selection = pick([candidate('a', 6, 2), candidate('b', 9, 1), candidate('c', 8, 1), candidate('d', 7)]);
    expect(selection.source).toBe('Top rated');
    expect(selection.players.map(player => [player.id, player.rank, player.source])).toEqual([['b', 1, 'Top rated'], ['c', 2, 'Top rated'], ['d', 3, 'Top rated']]);
  });
  it('places a player on exactly three votes by voting, ahead of better-rated players', () => {
    const selection = pick([candidate('a', 6, 3), candidate('b', 9, 2), candidate('c', 8)]);
    expect(selection.source).toBe('MVP vote');
    expect(selection.players.map(player => [player.id, player.rank, player.source])).toEqual([['a', 1, 'MVP vote'], ['b', 2, 'Top rated'], ['c', 3, 'Top rated']]);
  });
  it('breaks equal votes by day rating, the higher rating ranking above', () => {
    expect(pick([candidate('a', 7, 4), candidate('b', 8.5, 4), candidate('c', 9, 3)]).players.map(player => [player.id, player.rank]))
      .toEqual([['b', 1], ['a', 2], ['c', 3]]);
  });
  it('keeps a joint place only when votes and day ratings are both equal', () => {
    expect(pick([candidate('a', 8, 5), candidate('b', 8, 5)]).players.map(player => player.rank)).toEqual([1, 1]);
  });
  it('seats the three best rated when more than three players tie on votes', () => {
    expect(pick([candidate('a', 6, 3), candidate('b', 9, 3), candidate('c', 7, 3), candidate('d', 8, 3)]).players.map(player => [player.id, player.rank]))
      .toEqual([['b', 1], ['d', 2], ['c', 3]]);
  });
  it.each([0, 1, 2])('does not use a private sub-quorum score to break vote ties (%s raters)', raterCount => {
    const privateScore = { ...candidate('a', 9.9, 3), raterCount };
    const selection = pick([privateScore, candidate('b', 8, 3)]);
    expect(selection.players.map(player => [player.id, player.rank, player.dayRating]))
      .toEqual([['b', 1, 8], ['a', 2, null]]);
  });
  it('keeps equally voted players joint when neither has a quorum-qualified day rating', () => {
    const players = [{ ...candidate('a', 6, 3), raterCount: 1 }, { ...candidate('b', 9, 3), raterCount: 2 }];
    expect(pick(players).players.map(player => [player.id, player.rank, player.dayRating]))
      .toEqual([['a', 1, null], ['b', 1, null]]);
  });
  it('leaves the legacy rule, and so every earlier podium, exactly as it was', () => {
    const candidates = [candidate('a', 6, 2), candidate('b', 9, 1), candidate('c', 8, 1)];
    expect(selectPodiumPlayers(candidates, true)).toEqual(selectPodiumPlayers(candidates, true, 'legacy'));
    expect(selectPodiumPlayers(candidates, true).players.map(player => [player.id, player.source])).toEqual([['a', 'MVP vote'], ['b', 'MVP vote'], ['c', 'MVP vote']]);
  });
  it('reads the rule only from a recorded reveal', () => {
    expect(recordedPodiumRule({ podiumRule: PODIUM_VOTE_MINIMUM_RULE })).toBe(PODIUM_VOTE_MINIMUM_RULE);
    for (const payload of [undefined, null, {}, { podiumRule: 'something else' }, 'vote_minimum_3']) expect(recordedPodiumRule(payload)).toBe('legacy');
  });
});

describe('podium image fingerprint', () => {
  const card: Omit<PodiumCardData, 'version'> = { matchId: 'podium-match', title: 'EZ DUB', matchup: 'Home v Away', kickoffAt: '2026-10-15T17:00:00.000Z', timezone: 'America/New_York', venue: 'Pitch', score: { home: 3, away: 1, pending: false },
    ...selectPodiumPlayers([candidate('a')], false) };
  it('is stable and changes for every render input, including current overall rating', () => {
    const version = podiumCardVersion(card);
    expect(version).toMatch(/^pd7-[a-f0-9]{64}$/);
    expect(podiumCardVersion(structuredClone(card))).toBe(version);
    expect(podiumCardVersion({ ...card, players: [{ ...card.players[0]!, nickname: 'BIG KOK' }] })).not.toBe(version);
    for (const patch of [{ matchId: 'another-match' }, { title: 'Renamed' }, { matchup: 'New v Away' }, { venue: 'Other pitch' }, { source: 'MVP vote' as const },
      { kickoffAt: '2026-10-16T17:00:00.000Z' }, { timezone: 'UTC' }, { score: { home: 4, away: 1, pending: false } },
      ...['name', 'number', 'colour', 'dayRating', 'currentRating', 'rank', 'source'].map(key => ({ players: [{ ...card.players[0]!, [key]: key === 'name' ? 'New name' : key === 'colour' ? 'red' : key === 'source' ? 'MVP vote' : 2 }] }))]) {
      expect(podiumCardVersion({ ...card, ...patch } as Omit<PodiumCardData, 'version'>)).not.toBe(version);
    }
  });
});
