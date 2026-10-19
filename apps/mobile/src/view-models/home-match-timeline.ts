import { CHECKIN_OPENS_MINUTES_BEFORE } from '@campus-ball/shared';
import { LOCALE } from '@campus-ball/shared/config';
import type { MatchDetail } from '@campus-ball/shared/contract';
import { lineupClosesAt } from '@campus-ball/shared/match-rules';
import { HOME_REVEAL_WINDOW_MS } from './home-reveal';
import { resultEndsAt, resultRevealAt } from './home-result-banner';

export type TimelineState = 'done' | 'current' | 'upcoming' | 'missed' | 'unavailable';
export type MatchTimelineStep = { label: string; detail: string; state: TimelineState };

export function ratingsActuallyRevealed(match: MatchDetail, now: Date): boolean {
  if (match.status !== 'completed' && match.status !== 'settled') return false;
  if (match.ratingsRevealedAt != null) return Date.parse(match.ratingsRevealedAt) <= now.getTime();
  return match.ratingReceived?.status === 'revealed' || match.ratingReceived?.status === 'not_enough'
    || match.mvpResult?.status === 'revealed';
}

export function homeMatchTimeline(match: MatchDetail, now: Date): MatchTimelineStep[] {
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

export function latestFinishedTimeline(matches: readonly MatchDetail[], now: Date): MatchDetail | null {
  return matches.filter(match => {
    if (match.status !== 'completed' && match.status !== 'settled') return false;
    const reveal = match.ratingsRevealedAt ? Date.parse(match.ratingsRevealedAt) : NaN;
    const anchor = reveal <= now.getTime() ? reveal : resultEndsAt(match).getTime();
    return Number.isFinite(anchor) && anchor <= now.getTime() && now.getTime() < anchor + HOME_REVEAL_WINDOW_MS;
  }).sort((left, right) => resultEndsAt(right).getTime() - resultEndsAt(left).getTime())[0] ?? null;
}

export function homeTimelineNeedsRefresh(matches: readonly MatchDetail[], now: Date): boolean {
  return matches.some(match => !['draft', 'cancelled'].includes(match.status)
    && (!['completed', 'settled'].includes(match.status)
      || (!ratingsActuallyRevealed(match, now) && latestFinishedTimeline([match], now) !== null)));
}
