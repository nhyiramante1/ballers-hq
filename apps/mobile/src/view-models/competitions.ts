import { COMPETITION_LIMITS, roundRobin } from '@campus-ball/shared/competition';
import { LOCALE, TIMEZONE } from '@campus-ball/shared/config';
import type {
  Competition,
  CompetitionDetail,
  CompetitionFixture,
  CompetitionFormat,
} from '@campus-ball/shared/contract';

type ViewerAwareCompetitionDetail = CompetitionDetail & {
  viewer?: { isOrganizer: boolean };
};

/**
 * C2 owns the authoritative viewer flag. The fallback keeps the C1-only mock
 * inspectable until that contract is integrated; an explicit server answer
 * always wins over the account's currently selected mode.
 */
export function canManageCompetition(
  detail: CompetitionDetail,
  appMode: 'playing' | 'organizing',
): boolean {
  return (detail as ViewerAwareCompetitionDetail).viewer?.isOrganizer
    ?? appMode === 'organizing';
}

/**
 * **What the organiser's competition screens say — owner, 2026-09-26.**
 *
 * *"Tournament, league and just a basic match that reports results."* The server computes the table
 * and the bracket (C1's rules, run by C2); these helpers only turn that answer into words and decide
 * which one action the organiser has next. Nothing here re-scores a result.
 */

export function formatName(format: CompetitionFormat): 'League' | 'Knockout' {
  return format === 'league' ? 'League' : 'Knockout';
}

export function competitionStatusLabel(status: Competition['status']): string {
  return ({
    inviting: 'Waiting on squads',
    scheduled: 'Scheduled',
    in_play: 'In play',
    finished: 'Finished',
    cancelled: 'Cancelled',
  } as const)[status];
}

/** The compact list pill. Older servers omit progress, so the status remains a safe fallback. */
export function competitionStatusProgress(competition: Competition): string {
  const status = competitionStatusLabel(competition.status);
  if (competition.status !== 'in_play' || !competition.progress || competition.progress.total === 0) {
    return status;
  }
  return `${status} · ${competition.progress.completed}/${competition.progress.total}`;
}

/**
 * Whether the competition still takes organiser actions. C2: a competition is cancelled when one of
 * its squads is archived, suspended or loses its last member, and its unplayed fixtures are called
 * off — so there is nothing left to schedule and no tie left to settle. Finished is closed too.
 */
export function competitionIsOpen(competition: Competition): boolean {
  return competition.status !== 'cancelled' && competition.status !== 'finished';
}

/** What a cancelled competition says instead of a next step. Null while it is not cancelled. */
export function cancelledNotice(competition: Competition): string | null {
  return competition.status === 'cancelled'
    ? 'This competition was cancelled: a squad in it was removed or left, so its unplayed fixtures were called off. Results already played stay on the record.'
    : null;
}

/** "6 squads" counts who is actually in: declined squads are not part of the competition. */
export function competitionSubtitle(competition: Competition): string {
  const counted = competition.entries.filter((entry) => entry.status !== 'declined').length;
  return `${formatName(competition.format)} · ${counted} squad${counted === 1 ? '' : 's'}`;
}

export type EntryTally = { accepted: number; declined: number; invited: number; total: number };

export function entryTally(competition: Competition): EntryTally {
  const tally = { accepted: 0, declined: 0, invited: 0, total: competition.entries.length };
  for (const entry of competition.entries) tally[entry.status] += 1;
  return tally;
}

export function squadLimits(format: CompetitionFormat): { minimum: number; maximum: number } {
  return COMPETITION_LIMITS[format];
}

/** Why Create is shut, in the words the organiser needs — or null when it can go. */
export function createCompetitionProblem(name: string, format: CompetitionFormat, squadCount: number): string | null {
  const trimmed = name.trim();
  if (trimmed.length < 2) return 'Give it a name.';
  if (trimmed.length > 60) return 'Keep the name under 60 characters.';
  const { minimum, maximum } = squadLimits(format);
  if (squadCount < minimum) return `Add ${minimum - squadCount} more squad${minimum - squadCount === 1 ? '' : 's'} — a ${formatName(format).toLowerCase()} needs at least ${minimum}.`;
  if (squadCount > maximum) return `A ${formatName(format).toLowerCase()} takes at most ${maximum} squads.`;
  return null;
}

export type Pairing = { homeSquadId: string; awaySquadId: string; homeName: string; awayName: string };
export type RoundToSchedule = { round: number; name: string; pairings: Pairing[] };

export function squadName(detail: CompetitionDetail, squadId: string): string {
  return detail.competition.entries.find((entry) => entry.squadId === squadId)?.squadName ?? 'Squad';
}

/**
 * **The one round the organiser can schedule next, with who plays whom — or null.**
 *
 * Nothing is schedulable while any invitation is unanswered (the server refuses it too). A league's
 * pairings are the shared round robin over the accepted squads in entry order — the same call the
 * server makes, so the preview and the fixtures it creates agree. A knockout's are the server's own
 * bracket: the first round with ties whose two sides are known and not yet fixtured.
 */
export function nextRoundToSchedule(detail: CompetitionDetail): RoundToSchedule | null {
  const { competition, fixtures } = detail;
  if (!competitionIsOpen(competition)) return null;
  if (competition.entries.some((entry) => entry.status === 'invited')) return null;
  const name = (id: string) => squadName(detail, id);
  if (competition.format === 'league') {
    const accepted = competition.entries.filter((entry) => entry.status === 'accepted').map((entry) => entry.squadId);
    const { minimum, maximum } = squadLimits('league');
    if (accepted.length < minimum || accepted.length > maximum) return null;
    const all = roundRobin(accepted);
    const rounds = [...new Set(all.map((pairing) => pairing.round))].sort((a, b) => a - b);
    const next = rounds.find((round) => !fixtures.some((fixture) => fixture.round === round));
    if (next === undefined) return null;
    return {
      round: next,
      name: `Round ${next}`,
      pairings: all.filter((pairing) => pairing.round === next).map((pairing) => ({
        ...pairing, homeName: name(pairing.homeSquadId), awayName: name(pairing.awaySquadId),
      })),
    };
  }
  for (const round of detail.bracket ?? []) {
    const open = round.ties.filter((tie) => tie.home !== null && tie.away !== null && tie.matchId === null);
    if (open.length === 0) continue;
    return {
      round: round.round,
      name: round.name,
      pairings: open.map((tie) => ({
        homeSquadId: tie.home!.squadId,
        awaySquadId: tie.away!.squadId,
        homeName: tie.home!.squadName,
        awayName: tie.away!.squadName,
      })),
    };
  }
  return null;
}

/**
 * The knockout card's one progress sentence. Scheduling wins when the next sides are known;
 * otherwise the first scheduled, unresolved round explains which results are still needed.
 */
export function knockoutNextStep(detail: CompetitionDetail): string | null {
  if (detail.competition.format !== 'knockout' || !competitionIsOpen(detail.competition)) return null;
  const next = nextRoundToSchedule(detail);
  if (next) return `Schedule the ${next.name.toLowerCase()}`;
  const waiting = detail.bracket?.find((round) => round.ties.some((tie) =>
    tie.matchId !== null && tie.winnerSquadId === null));
  if (!waiting) return null;
  const roundName = waiting.name.toLowerCase().replace(/-finals$/, '-final');
  return `Waiting on ${roundName} results`;
}

export type FixtureRound = { round: number; fixtures: CompetitionFixture[] };

export function fixturesByRound(fixtures: readonly CompetitionFixture[]): FixtureRound[] {
  const rounds = new Map<number, CompetitionFixture[]>();
  for (const fixture of fixtures) rounds.set(fixture.round, [...(rounds.get(fixture.round) ?? []), fixture]);
  return [...rounds.entries()]
    .sort(([a], [b]) => a - b)
    .map(([round, list]) => ({
      round,
      fixtures: [...list].sort((a, b) => a.kickoffAt.localeCompare(b.kickoffAt)),
    }));
}

/**
 * **The order a fixtures list reads in — L4 (owner, 2026-09-27: "take a page from real fixture
 * lists").** Rounds with a fixture still to play come first, earliest first — that is what an
 * organiser is looking for; rounds already played follow, most recent first, so the latest results
 * sit nearest the top instead of below every old round.
 */
export function roundsForList(rounds: readonly FixtureRound[]): FixtureRound[] {
  const open = rounds.filter((round) => round.fixtures.some((fixture) => !fixture.result?.outcome));
  const done = rounds.filter((round) => !open.includes(round));
  return [...open].sort((a, b) => a.round - b.round).concat([...done].sort((a, b) => b.round - a.round));
}

export type FixtureDay = { day: string; fixtures: CompetitionFixture[] };

/** A round's fixtures under a heading per local day ("Sat, Oct 3"), kickoff order within each. */
export function fixturesByDay(fixtures: readonly CompetitionFixture[], timeZone: string = TIMEZONE): FixtureDay[] {
  const label = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', month: 'short', day: 'numeric', timeZone });
  const days: FixtureDay[] = [];
  for (const fixture of [...fixtures].sort((a, b) => a.kickoffAt.localeCompare(b.kickoffAt))) {
    const day = label.format(new Date(fixture.kickoffAt));
    const last = days[days.length - 1];
    if (last && last.day === day) last.fixtures.push(fixture);
    else days.push({ day, fixtures: [fixture] });
  }
  return days;
}

/** The crest C4 carries on each entry, found by squad; null draws initials. */
export function squadCrestFor(detail: CompetitionDetail, squadId: string) {
  return detail.competition.entries.find((entry) => entry.squadId === squadId)?.crest ?? null;
}

/** A knockout tie that finished level and counts, with nobody recorded as going through yet. */
export function tieNeedsWinner(format: CompetitionFormat, fixture: CompetitionFixture): boolean {
  return format === 'knockout'
    && fixture.counted
    && fixture.result?.outcome === 'draw'
    && fixture.tiebreakWinnerSquadId === null;
}

/** The score line, or what stands in for it: "2–1", "Forfeit", "Not played yet". */
export function fixtureScore(fixture: CompetitionFixture): string {
  const result = fixture.result;
  if (!result || result.outcome === null) return 'Not played yet';
  if (result.forfeitedSide) return 'Forfeit';
  if (result.homeScore === null || result.awayScore === null) return 'Result in';
  return `${result.homeScore}–${result.awayScore}`;
}

/** Whether the result is on the table yet — reported results wait out the challenge window. */
export function fixtureResultNote(
  fixture: CompetitionFixture,
  names?: { home: string; away: string },
): string | null {
  if (!fixture.result || fixture.result.outcome === null) return null;
  if (!fixture.counted) return 'Waiting to be confirmed';
  // The score column only has room for "Forfeit"; this line says who (owner's demo pass, 2026-09-26).
  const side = fixture.result.forfeitedSide;
  if (side === 'both') return 'Both squads forfeited';
  if (side && names) return `${side === 'home' ? names.home : names.away} forfeited`;
  return null;
}

/** Competition fixtures use the same 90-minute duration as the matches created by the server. */
export const COMPETITION_MATCH_DURATION_MIN = 90;

/**
 * The gaps the optional "fill in" offers between kickoffs on a venue.
 *
 * **"Same time" is a real choice — owner, 2026-09-27:** a venue like Phi Chi is big enough for two
 * or three matches at once, and that happens regularly. Nothing here assumes one match per venue.
 */
export const STAGGER_CHOICES = [
  { minutes: 0, label: 'Same time' },
  { minutes: 90, label: '90 min' },
  { minutes: 120, label: '2 hours' },
] as const;

/** Each fixture's kickoff, in pairing order: the first at `startIso`, the rest `staggerMin` apart. */
export function roundKickoffs(startIso: string, count: number, staggerMin: number): string[] {
  const start = new Date(startIso).getTime();
  return Array.from({ length: count }, (_, index) => new Date(start + index * staggerMin * 60_000).toISOString());
}

/** One fixture's place in a scheduled round: when, and on which pitch. */
export type RoundSlot = { kickoffAt: string; venueId: string };

/**
 * **Where and when each fixture of a round goes — owner, 2026-09-27: same-time kickoffs across
 * several pitches are key for an organiser.** Fixtures fill the chosen pitches at the same kickoff,
 * in the order the pitches were picked, then the next slot starts `gapMin` later: 3 fixtures on two
 * pitches is 4:00 on both, then 5:30 on the first. It is only a suggestion to fill the round with:
 * every fixture stays editable, and a gap of 0 puts them all on at once.
 */
export function roundSlots(startIso: string, count: number, venueIds: readonly string[], gapMin: number): RoundSlot[] {
  if (venueIds.length === 0) return [];
  const start = new Date(startIso).getTime();
  const gap = gapMin;
  return Array.from({ length: count }, (_, index) => ({
    kickoffAt: new Date(start + Math.floor(index / venueIds.length) * gap * 60_000).toISOString(),
    venueId: venueIds[index % venueIds.length]!,
  }));
}

/** One fixture of a round as the organiser is setting it: either half may still be unchosen. */
export type FixtureDraft = { kickoffAt: string | null; venueId: string | null };

/**
 * **The organiser decides each fixture's venue and kickoff; the app decides nothing — owner,
 * 2026-09-27.** Ready once every fixture has both. There is deliberately no overlap check: a venue
 * can host several matches at the same time (Phi Chi regularly has two or three going at once).
 */
export function roundDraftsReady(drafts: readonly FixtureDraft[]): boolean {
  return drafts.length > 0 && drafts.every((draft) => draft.kickoffAt !== null && draft.venueId !== null);
}

/** Picking a pitch adds it to the end of the order; picking it again takes it out. */
export function togglePitch(venueIds: readonly string[], venueId: string): string[] {
  return venueIds.includes(venueId) ? venueIds.filter((id) => id !== venueId) : [...venueIds, venueId];
}

/**
 * **Kickoff words, in the app's zone — never the device's.** The kickoff picker writes times in
 * `TIMEZONE` (as Arrange does), so every label here reads them back in the same zone. Formatting
 * with the device's zone showed "4:00 PM" in the picker and "8:00 PM" in the fixture list on any
 * phone outside it — found in the design pass.
 */
export function kickoffLabel(iso: string, style: 'time' | 'day-time' | 'date-time', timeZone: string = TIMEZONE): string {
  const options: Intl.DateTimeFormatOptions = style === 'time'
    ? { hour: 'numeric', minute: '2-digit' }
    : style === 'day-time'
      ? { weekday: 'short', hour: 'numeric', minute: '2-digit' }
      : { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' };
  return new Intl.DateTimeFormat(LOCALE, { ...options, timeZone }).format(new Date(iso));
}
