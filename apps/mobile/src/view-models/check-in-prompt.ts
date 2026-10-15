import { CHECKIN_OPENS_MINUTES_BEFORE } from '@campus-ball/shared';
import { lineupClosesAt, matchScheduledEnd } from '@campus-ball/shared/match-rules';

/**
 * **The check-in call — owner, 2026-09-29, after the first real match.** Three played and only one
 * checked in, and check-in is what makes a match count (ratings, attendance). So while check-in is
 * open for someone who is in and has not checked in, the app says so first, on Home and at the top
 * of the match screen, instead of as a line far down the match page.
 *
 * Worked out from the clock, not from `viewer.canCheckIn`: that is stamped when the screen loaded,
 * so a Home opened at 4:15 for a 5:00 kickoff would never show the call at 4:30. The server still
 * decides the check-in itself; this only decides when to ask.
 */
export type CheckInPrompt = {
  /**
   * `soon` before kickoff, `started` once the ball is rolling (late still counts), `ended` in the
   * twenty minutes after the end (a host's full time, else the scheduled end) that check-in stays open.
   */
  phase: 'soon' | 'started' | 'ended';
  /** Kept separate so the prominent card can give a long venue both of its title lines. */
  venueName: string;
  title: string;
  line: string;
};

type PromptMatch = {
  status: string;
  kickoffAt: string;
  durationMin: number;
  endedAt?: string | null;
  venue: { name: string };
  viewer: { rsvp: string | null; hasCheckedIn: boolean };
};

const CLOSED = new Set(['draft', 'settled', 'cancelled']);

export function checkInPrompt(match: PromptMatch, now: Date): CheckInPrompt | null {
  if (CLOSED.has(match.status)) return null;
  if (match.viewer.rsvp !== 'in' || match.viewer.hasCheckedIn) return null;
  const kickoff = new Date(match.kickoffAt);
  if (Number.isNaN(kickoff.getTime())) return null;
  const opens = new Date(kickoff.getTime() - CHECKIN_OPENS_MINUTES_BEFORE * 60_000);
  const endedAt = match.endedAt ? new Date(match.endedAt) : null;
  const closes = lineupClosesAt(kickoff, match.durationMin, endedAt);
  if (now < opens || now >= closes) return null;

  const title = `Check in at ${match.venue.name}`;
  if (now < kickoff) {
    const minutes = Math.max(1, Math.ceil((kickoff.getTime() - now.getTime()) / 60_000));
    return { phase: 'soon', venueName: match.venue.name, title, line: `Kickoff in ${minutes} min. Tap when you get to the pitch.` };
  }
  if (now >= (endedAt ?? matchScheduledEnd(kickoff, match.durationMin))) {
    const left = Math.max(1, Math.ceil((closes.getTime() - now.getTime()) / 60_000));
    return { phase: 'ended', venueName: match.venue.name, title, line: `Played? Check in so it counts. Closes in ${left} min.` };
  }
  const minutes = Math.floor((now.getTime() - kickoff.getTime()) / 60_000);
  return {
    phase: 'started',
    venueName: match.venue.name,
    title,
    line: minutes < 1 ? 'Kicking off now. Late still counts, so check in.' : `Started ${minutes} min ago. Late still counts, so check in.`,
  };
}
