import type {
  CompetitionEntry,
  CompetitionFixture,
  KnockoutRound,
  KnockoutSide,
  LeagueTableRow,
} from '../contract';

export const COMPETITION_LIMITS = {
  league: { minimum: 3, maximum: 12 },
  knockout: { minimum: 4, maximum: 16 },
} as const;

export type RoundRobinPairing = {
  round: number;
  homeSquadId: string;
  awaySquadId: string;
};

function validateEntrants(ids: readonly string[], format: keyof typeof COMPETITION_LIMITS): void {
  const { minimum, maximum } = COMPETITION_LIMITS[format];
  if (ids.length < minimum || ids.length > maximum) {
    throw new Error(`${format} competitions need ${minimum}-${maximum} squads`);
  }
  if (new Set(ids).size !== ids.length) throw new Error('Competition squads must be unique');
}

/** Deterministic circle scheduling with home/away balance no worse than one. */
export function roundRobin(squadIds: readonly string[]): RoundRobinPairing[] {
  validateEntrants(squadIds, 'league');
  const rotating: Array<string | null> = [...squadIds];
  if (rotating.length % 2 === 1) rotating.push(null);
  const balance = new Map(squadIds.map(squadId => [squadId, 0]));
  const pairings: RoundRobinPairing[] = [];

  for (let round = 0; round < rotating.length - 1; round += 1) {
    for (let index = 0; index < rotating.length / 2; index += 1) {
      const left = rotating[index] ?? null;
      const right = rotating[rotating.length - 1 - index] ?? null;
      if (left === null || right === null) continue;
      const leftHomeScore = Math.abs((balance.get(left) ?? 0) + 1) + Math.abs((balance.get(right) ?? 0) - 1);
      const rightHomeScore = Math.abs((balance.get(left) ?? 0) - 1) + Math.abs((balance.get(right) ?? 0) + 1);
      const swap = rightHomeScore < leftHomeScore ||
        (rightHomeScore === leftHomeScore && (round + index) % 2 === 1);
      const homeSquadId = swap ? right : left;
      const awaySquadId = swap ? left : right;
      balance.set(homeSquadId, (balance.get(homeSquadId) ?? 0) + 1);
      balance.set(awaySquadId, (balance.get(awaySquadId) ?? 0) - 1);
      pairings.push({ round: round + 1, homeSquadId, awaySquadId });
    }
    const moved = rotating.pop();
    if (moved === undefined) throw new Error('Round-robin rotation failed');
    rotating.splice(1, 0, moved);
  }
  return pairings;
}

function countedWinner(fixture: CompetitionFixture): string | null {
  if (!fixture.counted || fixture.result === null) return null;
  if (fixture.result.forfeitedSide === 'both') return null;
  if (fixture.result.forfeitedSide === 'home') return fixture.awaySquadId;
  if (fixture.result.forfeitedSide === 'away') return fixture.homeSquadId;
  if (fixture.result.outcome === 'home_win') return fixture.homeSquadId;
  if (fixture.result.outcome === 'away_win') return fixture.awaySquadId;
  if (fixture.result.outcome === 'draw') return fixture.tiebreakWinnerSquadId;
  return null;
}

export function leagueTable(
  entries: readonly CompetitionEntry[], fixtures: readonly CompetitionFixture[],
): LeagueTableRow[] {
  const accepted = entries.filter(entry => entry.status === 'accepted');
  const rows = new Map(accepted.map(entry => [entry.squadId, {
    position: 0,
    squadId: entry.squadId,
    squadName: entry.squadName,
    played: 0, won: 0, drawn: 0, lost: 0,
    goalsFor: 0, goalsAgainst: 0, goalDifference: 0, points: 0,
  } satisfies LeagueTableRow]));

  for (const fixture of fixtures) {
    if (!fixture.counted || fixture.result === null) continue;
    const home = rows.get(fixture.homeSquadId);
    const away = rows.get(fixture.awaySquadId);
    if (!home || !away) continue;
    home.played += 1;
    away.played += 1;
    if (fixture.result.forfeitedSide === 'both') {
      home.lost += 1;
      away.lost += 1;
      continue;
    }
    const winner = countedWinner(fixture);
    if (winner === null) {
      home.drawn += 1;
      away.drawn += 1;
      home.points += 1;
      away.points += 1;
    } else {
      const won = winner === home.squadId ? home : away;
      const lost = won === home ? away : home;
      won.won += 1;
      won.points += 3;
      lost.lost += 1;
    }
    if (fixture.result.homeScore !== null && fixture.result.awayScore !== null && fixture.result.forfeitedSide == null) {
      home.goalsFor += fixture.result.homeScore;
      home.goalsAgainst += fixture.result.awayScore;
      away.goalsFor += fixture.result.awayScore;
      away.goalsAgainst += fixture.result.homeScore;
    }
  }

  const sorted = [...rows.values()].map(row => ({
    ...row,
    goalDifference: row.goalsFor - row.goalsAgainst,
  })).sort((left, right) =>
    right.points - left.points ||
    right.goalDifference - left.goalDifference ||
    right.goalsFor - left.goalsFor ||
    left.squadName.localeCompare(right.squadName));

  let position = 0;
  sorted.forEach((row, index) => {
    const prior = sorted[index - 1];
    if (!prior || row.points !== prior.points || row.goalDifference !== prior.goalDifference || row.goalsFor !== prior.goalsFor) {
      position = index + 1;
    }
    row.position = position;
  });
  return sorted;
}

function bracketSeedOrder(size: number): number[] {
  if (size === 2) return [1, 2];
  const previous = bracketSeedOrder(size / 2);
  return previous.flatMap(seed => [seed, size + 1 - seed]);
}

function roundName(round: number, totalRounds: number, fieldSize: number): string {
  const remaining = totalRounds - round;
  if (remaining === 0) return 'Final';
  if (remaining === 1) return 'Semi-finals';
  if (remaining === 2) return 'Quarter-finals';
  return `Round of ${fieldSize / (2 ** (round - 1))}`;
}

function side(entry: CompetitionEntry | undefined): KnockoutSide | null {
  return entry ? { squadId: entry.squadId, squadName: entry.squadName, seed: entry.seed } : null;
}

export function knockoutBracket(
  entries: readonly CompetitionEntry[], fixtures: readonly CompetitionFixture[],
): KnockoutRound[] {
  const accepted = entries.filter(entry => entry.status === 'accepted');
  validateEntrants(accepted.map(entry => entry.squadId), 'knockout');
  if (new Set(accepted.map(entry => entry.seed)).size !== accepted.length) {
    throw new Error('Knockout seeds must be unique');
  }
  const seeded = [...accepted].sort((left, right) =>
    left.seed - right.seed ||
    left.squadName.localeCompare(right.squadName) ||
    left.squadId.localeCompare(right.squadId));
  const byNormalizedSeed = new Map(seeded.map((entry, index) => [index + 1, entry]));
  const byId = new Map(accepted.map(entry => [entry.squadId, entry]));
  const fieldSize = 2 ** Math.ceil(Math.log2(accepted.length));
  const totalRounds = Math.log2(fieldSize);
  let advancing: Array<CompetitionEntry | undefined> = bracketSeedOrder(fieldSize)
    .map(seed => byNormalizedSeed.get(seed));
  let lineages = advancing.map(entry => new Set(entry ? [entry.squadId] : []));
  const rounds: KnockoutRound[] = [];

  for (let round = 1; round <= totalRounds; round += 1) {
    const ties: KnockoutRound['ties'] = [];
    const next: Array<CompetitionEntry | undefined> = [];
    const nextLineages: Array<Set<string>> = [];
    const candidates = fixtures.filter(fixture => fixture.round === round);
    const usedMatchIds = new Set<string>();
    for (let index = 0; index < advancing.length; index += 2) {
      const home = advancing[index];
      const away = advancing[index + 1];
      const homeLineage = lineages[index] ?? new Set<string>();
      const awayLineage = lineages[index + 1] ?? new Set<string>();
      const fixture = candidates.find(candidate =>
        !usedMatchIds.has(candidate.matchId) &&
        ((homeLineage.has(candidate.homeSquadId) && awayLineage.has(candidate.awaySquadId)) ||
         (homeLineage.has(candidate.awaySquadId) && awayLineage.has(candidate.homeSquadId))));
      if (fixture) usedMatchIds.add(fixture.matchId);
      const automatic = home && awayLineage.size === 0
        ? home
        : away && homeLineage.size === 0
          ? away
          : undefined;
      const winner = automatic ?? (fixture ? byId.get(countedWinner(fixture) ?? '') : undefined);
      ties.push({
        home: side(fixture ? byId.get(fixture.homeSquadId) : home),
        away: side(fixture ? byId.get(fixture.awaySquadId) : away),
        matchId: fixture?.matchId ?? null,
        winnerSquadId: winner?.squadId ?? null,
      });
      next.push(winner);
      nextLineages.push(new Set([...homeLineage, ...awayLineage]));
    }
    rounds.push({ round, name: roundName(round, totalRounds, fieldSize), ties });
    advancing = next;
    lineages = nextLineages;
  }
  return rounds;
}
