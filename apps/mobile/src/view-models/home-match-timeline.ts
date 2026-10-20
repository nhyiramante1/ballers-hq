import { CHECKIN_OPENS_MINUTES_BEFORE } from '@campus-ball/shared';
import { LOCALE } from '@campus-ball/shared/config';
import type { MatchDetail, MatchSummary } from '@campus-ball/shared/contract';
import { lineupClosesAt } from '@campus-ball/shared/match-rules';
import { HOME_REVEAL_WINDOW_MS } from './home-reveal';
import { resultEndsAt, resultRevealAt } from './home-result-banner';

export type TimelineState = 'done' | 'current' | 'upcoming' | 'missed' | 'unavailable';
export type MatchTimelineStep = { label: string; detail: string; state: TimelineState };
/**
 * #279 fix 1: a summary, with the two detail fields `ratingsActuallyRevealed` can fall back to
 * left optional — see that function for why a summary still gets the same answer.
 */
export type TimelineMatch = MatchSummary & Partial<Pick<MatchDetail, 'ratingReceived' | 'mvpResult'>>;

/**
 * **#279 fix 1: safe on a summary, which lacks `ratingReceived` and `mvpResult`.** The fallback
 * below only runs when `ratingsRevealedAt` is null, and the server answers both fields `pending`
 * in exactly that case (`receivedRatingResult` and the `mvpResult` projection both key on
 * `ratingsRevealedAt`). So the fields a summary lacks would have said "not revealed" anyway, and a
 * summary and its detail agree. The fallback stays for older rows and any future path that sets one.
 */
export function ratingsActuallyRevealed(match: TimelineMatch, now: Date): boolean {
  if (match.status !== 'completed' && match.status !== 'settled') return false;
  if (match.ratingsRevealedAt != null) return Date.parse(match.ratingsRevealedAt) <= now.getTime();
  return match.ratingReceived?.status === 'revealed' || match.ratingReceived?.status === 'not_enough'
    || match.mvpResult?.status === 'revealed';
}

export function homeMatchTimeline(match: TimelineMatch, now: Date): MatchTimelineStep[] {
  const finished = match.status === 'completed' || match.status === 'settled';
  const cancelled = match.status === 'cancelled';
  const draft = match.status === 'draft';
  const closed = cancelled || draft;
  const kickoff = new Date(match.kickoffAt);
  const started = !closed && (match.status === 'live' || finished);
  const locked = match.lockedAt !== null || ['locked', 'at_risk', 'live'].includes(match.status);
  const answered = match.viewer.rsvp !== null;
  const checkedIn = match.viewer.hasCheckedIn || match.viewer.attendance === 'present' || match.viewer.attendance === 'late';
  const checkInClosed = closed || match.status === 'settled' || now >= lineupClosesAt(kickoff, match.durationMin, match.endedAt ? new Date(match.endedAt) : null);
  const checkInOpens = new Date(kickoff.getTime() - CHECKIN_OPENS_MINUTES_BEFORE * 60_000);
  const checkInOpen = !checkInClosed && now >= checkInOpens;
  const absent = match.viewer.attendance === 'no_show';
  const notPlaying = match.viewer.rsvp !== 'in' && !checkedIn;
  const revealed = ratingsActuallyRevealed(match, now);
  const time = (value: Date) => new Intl.DateTimeFormat(LOCALE, {
    hour: 'numeric', minute: '2-digit', hour12: true, timeZone: match.squad.timezone,
  }).format(value);
  /** "6:30 PM" today, "Mon 6:30 PM" on another day, in the squad's timezone. */
  const revealLabel = () => {
    const at = resultRevealAt(match);
    const day = (value: Date) => new Intl.DateTimeFormat(LOCALE, { weekday: 'short', timeZone: match.squad.timezone }).format(value);
    const dateKey = (value: Date) => new Intl.DateTimeFormat(LOCALE, { dateStyle: 'short', timeZone: match.squad.timezone }).format(value);
    return dateKey(at) === dateKey(now) ? time(at) : `${day(at)} ${time(at)}`;
  };
  const current = finished ? 'RATINGS' : started ? 'FULL TIME' : !answered ? 'ANSWER'
    : locked ? (checkedIn || notPlaying ? 'FULL TIME' : 'CHECK-IN') : answered ? 'LOCK' : 'ANSWER';
  const state = (label: string, done: boolean): TimelineState => done ? 'done' : closed ? 'unavailable' : current === label ? 'current' : 'upcoming';
  const answer = match.viewer.rsvp === 'in' ? "You're in" : match.viewer.rsvp === 'out' ? "You're out"
    : match.viewer.rsvp === 'conditional' ? 'In if it locks' : match.viewer.rsvp === 'waitlist' ? 'Waitlisted' : 'Needed';
  return [
    { label: 'ANSWER', detail: answered ? answer : started || closed ? 'No answer' : 'Needed', state: !answered && started ? 'missed' : state('ANSWER', answered) },
    { label: 'LOCK', detail: locked ? `${match.counts.confirmed} confirmed` : finished ? 'Not locked' : cancelled ? 'Called off' : draft ? 'Not published' : match.counts.confirmed >= match.minPlayers ? 'Ready to lock' : `${match.minPlayers - match.counts.confirmed} more needed`, state: !locked && finished ? 'unavailable' : state('LOCK', locked) },
    { label: 'CHECK-IN', detail: checkedIn ? (match.viewer.attendance === 'late' ? 'Late arrival' : 'Checked in')
      : absent ? 'Absent' : closed ? 'Closed' : notPlaying ? (answered ? 'Not playing' : 'Answer first') : checkInClosed ? 'Not checked in' : checkInOpen ? 'Open now' : `Opens ${time(checkInOpens)}`,
      state: checkedIn ? 'done' : absent || (checkInClosed && !closed && !notPlaying) ? 'missed' : closed || notPlaying ? 'unavailable' : checkInOpen ? 'current' : state('CHECK-IN', false) },
    { label: 'FULL TIME', detail: cancelled ? 'Called off' : draft ? 'Not scheduled' : finished ? time(resultEndsAt(match)) : started ? 'In progress' : time(resultEndsAt(match)), state: state('FULL TIME', finished) },
    // Owner, 2026-10-19: say when ratings reveal rather than "awaiting reveal".
    { label: 'RATINGS', detail: revealed ? 'Revealed' : closed ? 'Unavailable' : !finished ? 'After full time'
      : match.viewer.canRate && !match.viewer.hasRatedTeammates ? 'Rate teammates'
        : `${match.viewer.canRate ? 'Rated · reveals' : 'Reveals'} ${revealLabel()}`, state: state('RATINGS', revealed) },
  ];
}

/** Selects on summary fields only; generic so a caller holding details gets a detail back. */
export function latestFinishedTimeline<T extends MatchSummary>(matches: readonly T[], now: Date): T | null {
  return matches.filter(match => {
    if (match.status !== 'completed' && match.status !== 'settled') return false;
    const reveal = match.ratingsRevealedAt ? Date.parse(match.ratingsRevealedAt) : NaN;
    const anchor = reveal <= now.getTime() ? reveal : resultEndsAt(match).getTime();
    return Number.isFinite(anchor) && anchor <= now.getTime() && now.getTime() < anchor + HOME_REVEAL_WINDOW_MS;
  }).sort((left, right) => resultEndsAt(right).getTime() - resultEndsAt(left).getTime())[0] ?? null;
}

const LIVE_POLL_LEAD_MS = 2 * 60 * 60_000;
const LIVE_POLL_TAIL_MS = 60 * 60_000;
const REVEAL_POLL_LEAD_MS = 10 * 60_000;
const REVEAL_POLL_TAIL_MS = 60 * 60_000;

/** Network polling is bounded; the local timeline clock advances independently. */
export function homeTimelineNeedsRefresh(matches: readonly MatchSummary[], now: Date): boolean {
  const at = now.getTime();
  return matches.some(match => {
    if (match.status === 'draft' || match.status === 'cancelled') return false;
    const finished = match.status === 'completed' || match.status === 'settled';
    if (!finished) {
      return at >= Date.parse(match.kickoffAt) - LIVE_POLL_LEAD_MS
        && at <= resultEndsAt(match).getTime() + LIVE_POLL_TAIL_MS;
    }
    if (ratingsActuallyRevealed(match, now)) return false;
    const reveal = resultRevealAt(match).getTime();
    return at >= reveal - REVEAL_POLL_LEAD_MS && at <= reveal + REVEAL_POLL_TAIL_MS;
  });
}
