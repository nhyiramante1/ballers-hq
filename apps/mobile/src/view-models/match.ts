import { LOCALE, TIMEZONE } from '@campus-ball/shared/config';
import type { MatchDetail, MatchPlayer, MatchRole, MatchSummary } from '@campus-ball/shared/contract';
import { acceptsMatchActions, countsAsConfirmed, isFinished, onMyWayIsPending, playerHasArrived, rsvpCountsAsConfirmed, showsInRecent } from '@campus-ball/shared/match-rules';
import { dropOutCountsAsNoShow, dropOutCutoff } from '@campus-ball/shared/reminders';
import { zonedParts, zonedWallTimeToUtc } from '@campus-ball/shared/time';

import { kickoffDateLabel, kickoffTimeLabel } from '@/components/create/kickoff-picker-labels';


const statusPriority: Record<MatchSummary['status'], number> = {
  live: 0,
  at_risk: 1,
  locked: 2,
  filling: 3,
  draft: 4,
  completed: 5,
  settled: 6,
  cancelled: 7,
};

/**
 * Whether the server will accept an action on this match at all.
 *
 * Covers RSVP, roles and guest tap-in with one predicate: `decideRsvp` refuses an
 * unpublished or cancelled match and anything past its end, role claims refuse `draft`,
 * `cancelled`, `completed` and `settled`, and `assertGuestTapInAllowed` refuses the same
 * four. The screens used to render those controls regardless, which meant offering a
 * button whose only possible outcome was an error the reader could not have predicted.
 *
 * **No longer a near-copy.** This and `acceptsGuestTapIn` on web were two hand-maintained
 * lists of the same four names, and this docblock used to say consolidating them into
 * `packages/shared` was the right end state but not mine to take. The owner cleared it on
 * 2026-08-16 and the server's `assertGuestTapInAllowed` delegates to the same declaration.
 *
 * `live` is deliberately *open* — see the shared module for why. The mock's disagreement
 * about `live` is fixed as of this change; it is no longer a live drift.
 */
export { acceptsMatchActions as acceptsActions } from '@campus-ball/shared/match-rules';

/**
 * Whether to surface a prominent re-join near the top of the match screen — CV-101b.
 *
 * The RSVP control sits below the lineup, so after backing out the re-join was a full scroll
 * away and read as *unavailable* — the owner said they might think they could not opt back in at
 * all. This is the condition for an above-the-fold affordance that duplicates the action without
 * replacing the control below.
 *
 * Both halves are load-bearing. `out`, because there is nothing to re-join otherwise; and the
 * match still **accepting actions**, because a re-join prompt on a locked or finished match would
 * offer a tap the server refuses — the same live-vs-finished mistake CV-84 and CN-B1 corrected on
 * other surfaces. It shares `acceptsMatchActions` with the control below rather than re-deriving,
 * so the prompt cannot outlive the control it points at.
 */
export function showsRejoinPrompt(status: MatchSummary['status'], rsvp: string | null): boolean {
  return rsvp === 'out' && acceptsMatchActions(status);
}

/** Why the controls are gone, in the reader's terms rather than the server's. */
export function closedCopy(status: MatchSummary['status']): string {
  switch (status) {
    case 'cancelled':
      return 'This match was called off. Nothing more to answer.';
    case 'completed':
    case 'settled':
      return 'This match is over. There is nothing left to answer or claim.';
    case 'draft':
      return 'This ball has not been called yet, so nobody can answer it.';
    default:
      return '';
  }
}

export function cancelledMatchPresentation(status: MatchSummary['status']): {
  title: string;
  body: string;
} | null {
  return status === 'cancelled'
    ? {
        title: 'Match was called off',
        body: 'This ball is cancelled. Lineups, roles, RSVP, and check-in are closed.',
      }
    : null;
}

/**
 * Upcoming matches, soonest-and-most-urgent first.
 *
 * **Terminal statuses are filtered out, not merely sorted last.** Ordering them to the
 * bottom is only a disguise: the server lists every non-draft match indefinitely, so once
 * the live ones age out a *cancelled* match becomes the home screen's "Next ball". A
 * screen whose whole job is answering "is there a ball on" would then answer with a match
 * that was called off.
 *
 * **`isFinished` now comes from `@campus-ball/shared/match-rules` — CV-64.** It lived here and
 * again on the web home, identically, and this docblock used to say the matching name was "so
 * the next person sees there are two". They were seen for weeks and stayed two. One declaration
 * is what actually stops them drifting.
 */
/**
 * Whether this screen is still describing a match that is *going to happen* — CV-84.
 *
 * **One predicate rather than four, because the four sections hide for one reason.** A
 * forthcoming match and a finished one are different screens sharing a layout: likely turnout,
 * your RSVP, the verified squad and check-in all answer *what is going to happen*, and at full
 * time they stop being about anything. The owner's report was that a completed match shows the
 * same two people twice and predicts a turnout for a game already played.
 *
 * **What survives is Recap, the roles, and rating** — the record and the one action still open.
 *
 * Keyed on {@link isFinished} rather than on a time comparison, so it agrees with the badge, the
 * Recent section and the server's own derivation instead of being a fifth opinion about when a
 * match is over.
 */
/**
 * When a finished match was actually played — CV-84.
 *
 * **Replaces "Kickoff time reached", which the owner called fluff and which it is**: a countdown
 * that has run out says only that time passed. A date says which evening this was, which is the
 * question somebody opening a played match actually has.
 *
 * Formatted through `kickoffDateLabel` and `kickoffTimeLabel` rather than a fifth date format —
 * they read the squad's wall clock, which is what CV-50 spent seven review rounds establishing.
 */
export function playedOnLabel(kickoffAt: string, timeZone: string): string {
  const parts = zonedParts(new Date(kickoffAt), timeZone);
  return `${kickoffDateLabel(parts)} · ${kickoffTimeLabel(parts)}`;
}

export function showsPreMatchSections(status: MatchSummary['status']): boolean {
  return !isFinished(status);
}

/**
 * Whether a lineup is still a pre-lock suggestion rather than part of the match record.
 *
 * `lockedAt === null` alone is not enough: completed and settled fixtures imported before the
 * locking flow existed can legitimately have no lock timestamp. Once the match is over, its
 * lineup is the recorded lineup and must not be relabelled as provisional on either the detail
 * screen or the editor.
 */
export function lineupIsProvisional(match: Pick<MatchSummary, 'status'> & { lockedAt: string | null }): boolean {
  return match.lockedAt === null && !isFinished(match.status);
}

/**
 * **A number nobody has chosen is worse than no number.**
 *
 * An organiser fixture is `draft` until both squads accept (§2 of the organiser design), and a
 * neutral organiser sets no minimum for anybody — the server stores `homeMinPlayers ?? 2` precisely
 * because there is nothing to store. So the lock bar rendered "2 MORE TO LOCK" against a threshold
 * no squad had agreed, on a match where `draft` refuses check-in and nobody can answer yet.
 *
 * **Narrow on purpose.** An ordinary draft keeps its lock bar: its host chose that number and is
 * setting the match up to publish. The only case removed is the one where the number is a
 * placeholder and the roster is closed to everybody.
 */
export function showsLockProgress(match: {
  status: MatchSummary['status'];
  organizerId?: string | null;
}): boolean {
  if ((match.organizerId ?? null) !== null && match.status === 'draft') return false;
  return showsPreMatchSections(match.status);
}

/**
 * Upcoming matches in the order a person needs to act on them.
 *
 * Published matches form the first bucket because Home and Squad use element zero as the hero:
 * a private setup object must not hide the next playable match. Kickoff leads within each bucket,
 * while state remains a deterministic tie-breaker for matches at the same instant. Drafts stay in
 * the result so a host with no published upcoming match can still reach their setup.
 */
export function orderMatches<T extends MatchSummary>(matches: T[]): T[] {
  return matches
    .filter((match) => !isFinished(match.status))
    .sort((a, b) =>
      Number(a.status === 'draft') - Number(b.status === 'draft') ||
      new Date(a.kickoffAt).getTime() - new Date(b.kickoffAt).getTime() ||
      statusPriority[a.status] - statusPriority[b.status],
    );
}

/**
 * The played matches home still has something to say about — CV-52.
 *
 * **The counterpart to `orderMatches`' filter, not an exception to it.** That function drops
 * every finished match so the screen can answer "is there a ball on" without a cancelled one
 * claiming to be next. Correct, and it was the whole of why a finished match left the product:
 * home is the only list surface in either app, so the only route back was a share link somebody
 * had kept — taking CV-35's vouching correction with it, and CV-37's rating screen with that.
 *
 * **Most recent first**, the reverse of `orderMatches`, because the two lists answer opposite
 * questions. There is no status priority here: everything in this list is `completed`, so the
 * only axis left is when it was played.
 */
export function recentMatches<T extends MatchSummary>(matches: T[], now: Date = new Date()): T[] {
  return matches
    .filter((match) => showsInRecent(match, now))
    .sort((a, b) => new Date(b.kickoffAt).getTime() - new Date(a.kickoffAt).getTime());
}

export function countdownLabel(kickoffAt: string, now = new Date()): string {
  const minutes = Math.round((new Date(kickoffAt).getTime() - now.getTime()) / 60_000);
  if (minutes <= 0) return 'Kickoff time reached';
  if (minutes < 60) return `Starts in ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  // "Starts in 221h" is arithmetic the reader has to do (walk-through, 2026-09-15).
  if (hours >= 48) return `Starts in ${Math.floor(hours / 24)} days`;
  const remaining = minutes % 60;
  return remaining === 0 ? `Starts in ${hours}h` : `Starts in ${hours}h ${remaining}m`;
}

export function statusLabel(status: MatchSummary['status']): string {
  return ({ draft: 'DRAFT', filling: 'FILLING', locked: 'MATCH IS ON', at_risk: 'AT RISK', live: 'LIVE', completed: 'COMPLETED', settled: 'SETTLED', cancelled: 'CANCELLED' })[status];
}

/**
 * The wall-clock time, in the squad's zone, after which a drop-out is recorded.
 *
 * Not exported: `dropOutNotice` is the only thing that has ever wanted it — CV-98.
 */
function dropOutDeadlineLabel(kickoffAt: string, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone,
  }).format(dropOutCutoff(new Date(kickoffAt)));
}

export type DropOutNotice = { tone: 'secondary' | 'warning'; text: string };

/**
 * What tapping "I'm out" will actually cost, in words.
 *
 * CB-6 enforces the T-2h rule server-side and every screen was silent about it, which
 * makes the show-rate percentage a number you can damage without ever being told the
 * rule. Three states rather than two:
 *
 * - **Not locked.** `attendance.ts` returns early on `lockedAt === null`, and only members
 *   of the lock snapshot are ever marked, so a player who drops while the ball is filling
 *   cannot be recorded at all. Naming a deadline here would invent a consequence.
 * - **Locked, before the cutoff.** The deadline is real and worth planning around.
 * - **Locked, after it.** The copy *changes* rather than disappearing — a deadline that
 *   vanishes once it bites is how someone taps "I'm out" believing it is still free.
 *
 * Never phrased as a warning against dropping out. The honest signal opens a pitch place
 * for the bench on an ordinary ball, or moves up that squad's own bench, and beats
 * the silence that reads the same as a no-show.
 *
 * Silent for any viewer who cannot be marked in the first place. Adjudication walks the
 * lock snapshot, which is `players.filter(countsAsConfirmed)` captured at lock, so a
 * waitlisted viewer — or one who has not RSVP'd — is never a candidate, and telling them
 * a drop would cost a no-show states a consequence the server will not apply. Also silent
 * once the viewer is already `out`: they have no drop left to make, and past the cutoff
 * the copy would read as a verdict on the drop they *did* make, which may well have been
 * in time. Confirming that they made it is a fair thing to show, but it is different copy
 * and belongs in its own change rather than smuggled in here.
 *
 * `viewer.rsvp` is a **proxy** for snapshot membership, not the real predicate — the
 * snapshot is not on `MatchDetail` and the client cannot see it. It is still wrong for
 * someone who confirmed *after* lock, who is also never marked. That residual is much
 * smaller than showing the line to everyone; do not add a contract field to close it
 * without asking first.
 */
export function dropOutNotice(
  match: Pick<MatchDetail, 'status' | 'lockedAt' | 'kickoffAt' | 'viewer' | 'squad' | 'awaySquad'>,
  now = new Date(),
): DropOutNotice | null {
  // Adjudication has already run or will never run; there is no consequence to describe.
  if (match.status === 'cancelled' || match.status === 'completed' || match.status === 'settled') {
    return null;
  }
  if (!rsvpCountsAsConfirmed(match.viewer.rsvp)) return null;
  if (match.lockedAt === null) {
    return { tone: 'secondary', text: 'Nothing counts until this ball locks — drop out now and it leaves no mark.' };
  }
  if (dropOutCountsAsNoShow(new Date(match.kickoffAt), now)) {
    const placeCopy = match.awaySquad == null
      ? 'it opens a pitch place for the bench.'
      : "someone from your squad's bench moves up.";
    return { tone: 'warning', text: `Dropping out now counts as a no-show. Still worth doing — ${placeCopy}` };
  }
  return {
    tone: 'secondary',
    text: `Free to drop out until ${dropOutDeadlineLabel(match.kickoffAt, match.squad.timezone)}. After that it counts as a no-show.`,
  };
}

/**
 * Who the host can hand the ball to.
 *
 * Uses the server's `countsAsConfirmed`, which moved to `@campus-ball/shared/match-rules`
 * with CN-16 — this docblock previously explained why it had to be transcribed instead,
 * since the predicate lived in `apps/web/src/server/match/state.ts` over `PlayerFacts` and
 * mobile could not import it. It is now one declaration and the disagreement is gone rather
 * than tolerated. The server still re-derives the nominee at write time and falls back to
 * its own automatic choice if this list is stale.
 *
 * Keyed by `userId` rather than the roster-row `id`: the transfer endpoint matches a
 * nominee on `userId`, and for the same player those are two different values.
 */
export function hostHandoffCandidates(
  match: Pick<MatchDetail, 'players'>,
  viewerId: string | null,
): Array<{ userId: string; displayName: string }> {
  return match.players.flatMap((player) =>
    player.userId !== null &&
    player.userId !== viewerId &&
    countsAsConfirmed(player)
      ? [{ userId: player.userId, displayName: player.displayName }]
      : []);
}

export function separateRoster(players: MatchPlayer[]) {
  return {
    verified: players.filter((player) => player.isVerified),
    pendingGuests: players.filter((player) => !player.isVerified),
  };
}

/**
 * **The roster grouped by squad in a squad match — walk-through, 2026-09-15.** "Verified squad · 8"
 * listed both squads' players as one squad, so nothing said who was on which side. A squad match
 * gets one section per squad, the reader's own first and starred; ordinary matches keep one list.
 * The squad heading states how many are actually in, while the rows retain out players so their
 * answer remains visible. Counting rows made a 6/7 lock card contradict a "Squad · 7" heading.
 */
export function rosterSections(
  match: { squad: { id: string; name: string }; awaySquad?: { id: string; name: string } | null; viewer: { viewerSquadId?: string | null } },
  verified: MatchPlayer[],
): { key: string; title: string; players: MatchPlayer[] }[] {
  const away = match.awaySquad ?? null;
  if (away === null) return [{ key: 'all', title: `Verified squad · ${verified.length}`, players: verified }];
  const viewer = match.viewer.viewerSquadId ?? null;
  const sides = viewer === away.id ? [away, match.squad] : [match.squad, away];
  const sections = sides.map((squad) => {
    const players = verified.filter((player) => player.squadId === squad.id);
    const confirmed = players.filter(countsAsConfirmed).length;
    return { key: squad.id, title: `${squad.id === viewer ? '★ ' : ''}${squad.name} · ${confirmed} in`, players };
  }).filter((section) => section.players.length > 0);
  const unattributed = verified.filter((player) => player.squadId !== match.squad.id && player.squadId !== away.id);
  if (unattributed.length > 0) sections.push({ key: 'other', title: `Also here · ${unattributed.length}`, players: unattributed });
  return sections;
}

/**
 * CV-35's record and its correction, re-exported rather than reimplemented.
 *
 * Same reason `acceptsActions` above is a re-export: both surfaces need the identical
 * record, so it lives in `@campus-ball/shared/match-rules` beside `rsvpBadge`, which is
 * there for exactly this reason. The screen imports it from shared directly; this line
 * exists so the next person looking for attendance in the view model finds where it went
 * instead of writing the second copy.
 */
export { attendanceReview, type AttendanceRow, type AttendanceReview } from '@campus-ball/shared/match-rules';

export function requiredRoleBlocker(match: Pick<MatchDetail, 'roles'>): string | null {
  const missing = match.roles.filter((role) => role.isRequired && role.claimedBy === null).map((role) => role.kind);
  return missing.length === 0 ? null : `${missing.join(', ')} required before lock`;
}

export function viewerOwnsRole(role: MatchRole, viewerId: string | null): boolean {
  return viewerId !== null && role.claimedBy?.id === viewerId;
}

/**
 * What an unclaimed role says once the match no longer accepts actions — CV-80.2.
 *
 * `open` mirrors `acceptsActions`. Before this, an unclaimed role on a finished match still
 * read "Open" beside a disabled "Claim" — a control that *looks* live but is not, which is
 * the exact confusion a disabled-not-hidden button was already ruled out for on the RSVP
 * controls further down this screen. `Absent` states the fact — nobody brought it — instead
 * of an invitation nobody can act on any more.
 */
export function roleCopy(role: Pick<MatchRole, 'claimedBy' | 'isRequired'>, open: boolean): string {
  if (role.claimedBy) return role.claimedBy.displayName;
  if (!open) return 'Absent';
  return role.isRequired ? 'Required' : 'Open';
}

/**
 * 4:00 PM in the squad's zone — after classes. Matches the web screen's hour.
 *
 * **Numbers only, since CV-50.** The display-string twin (`DEFAULT_KICKOFF_TIME = '4:00 PM'`)
 * existed for a typed field that no longer exists on this surface, and a test held the two
 * spellings in step. The picker takes parts, so there is one spelling left and nothing to keep
 * in step. The web app still has its own string default, for its own typed inputs.
 */
export const DEFAULT_KICKOFF_HOUR = 16;
export const DEFAULT_KICKOFF_MINUTE = 0;

/**
 * The kickoff a picker produced, as the instant the server stores — CV-50.
 *
 * **A picker cannot emit an invalid date, which is why this has no failure case** where the
 * typed `kickoffIso` it replaced had three. That is the whole argument for CV-50 over patching
 * CV-48's error copy and CV-49's drift: February 30th and `16:00` were only reachable because
 * the screen accepted typed text. That function is gone from this app as of CV-59.
 *
 * **The picked `Date` is read for its wall-clock fields, not its instant.** A picker hands
 * back a value in the *device's* zone, and this app schedules in the squad's zone — so
 * 4:00 PM means 4:00 PM at the pitch, whoever is holding the phone and wherever they are.
 * Taking `picked.toISOString()` directly would silently shift the match for anyone whose
 * phone is set to another zone, which is a bug that appears only when travelling and is
 * invisible in every test written at a desk.
 *
 * The conversion is `zonedWallTimeToUtc`, which is also what the web app's own `kickoffIso`
 * calls, so the two surfaces cannot disagree about what a wall time means.
 */
export type KickoffParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
};

/**
 * The instant a chosen wall time denotes at the pitch, or `null` when there is no such
 * instant — CV-50.
 *
 * **`null` exists because a picker validates the *device's* calendar, not the squad's.**
 * Part 1 of this change claimed the picker path had no failure case. Codex New showed that
 * is only true locally: a phone outside Detroit can offer `2026-03-08 02:30`, which Detroit
 * skips entirely at the spring change. `zonedWallTimeToUtc` maps it to an instant that reads
 * back as **01:30** — a silent one-hour move of somebody's match, produced by a control that
 * cannot show an error.
 *
 * So the result is round-tripped: convert, read the instant back in the squad's zone, and
 * refuse if the wall time that comes out is not the one that went in. **An hour that does not
 * exist has to be refusable**, which is why the screen keeps a small error path even though
 * invalid calendar dates are gone.
 *
 * The autumn repeat is deliberately *not* refused. 01:30 happens twice there, so both answers
 * are real times; picking the earlier is a choice rather than a fault, and `zonedWallTimeToUtc`
 * already settles it consistently.
 */
export function kickoffIsoFromParts(parts: KickoffParts, timeZone: string): string | null {
  // Both calls take the same zone deliberately. The round-trip check is only meaningful if it
  // reads back in the zone the value was written in; defaulting either one made this agree with
  // itself in Detroit while storing the wrong instant for everybody else.
  const instant = zonedWallTimeToUtc(parts, timeZone);
  const readBack = zonedParts(instant, timeZone);
  if (
    readBack.year !== parts.year ||
    readBack.month !== parts.month ||
    readBack.day !== parts.day ||
    readBack.hour !== parts.hour ||
    readBack.minute !== parts.minute
  ) return null;
  return instant.toISOString();
}

/**
 * What the picker opens on, **in the squad's zone rather than the device's**.
 *
 * Today at the default hour, rolling to tomorrow once that hour has passed — the rule
 * `defaultKickoffDate` already encoded, expressed as parts.
 *
 * **The zone matters and the first version got it wrong.** It copied `now` and used local
 * `setHours`/`setDate`, so a phone in Tokyo at `2026-08-22 00:00` — while Detroit is still on
 * `2026-08-21 11:00` — opened on August 22, a day after the one the squad is living in. Found
 * by Codex New. Reading the day from `zonedParts` makes the default mean the same thing
 * wherever the host is standing.
 */
export function defaultKickoffParts(timeZone: string, now = new Date()): KickoffParts {
  const today = zonedParts(now, timeZone);
  const at: KickoffParts = {
    year: today.year,
    month: today.month,
    day: today.day,
    hour: DEFAULT_KICKOFF_HOUR,
    minute: DEFAULT_KICKOFF_MINUTE,
  };
  const todayIso = kickoffIsoFromParts(at, timeZone);
  if (todayIso !== null && new Date(todayIso).getTime() > now.getTime()) return at;

  // Calendar arithmetic in the squad's zone: `Date.UTC` rolls month and year, and reading the
  // result back as UTC fields keeps it a pure date calculation with no offset applied twice.
  const next = new Date(Date.UTC(today.year, today.month - 1, today.day + 1));
  return {
    year: next.getUTCFullYear(),
    month: next.getUTCMonth() + 1,
    day: next.getUTCDate(),
    hour: DEFAULT_KICKOFF_HOUR,
    minute: DEFAULT_KICKOFF_MINUTE,
  };
}

/**
 * The wall-clock parts a typed date and time denote, or `null` if they denote none.
 *
 * **Exists so the fallback never round-trips through an instant.** It validated with the
 * since-removed `kickoffIso` and then read the resulting ISO back with device-local getters —
 * in Tokyo, Detroit's `2026-08-22 16:30` came back as `2026-08-23 05:30` and *that* was sent
 * upstream. Found by Codex New. Parts in, parts out: the instant is only produced at submit.
 */
export function kickoffPartsFromText(dateText: string, timeText: string, timeZone: string): KickoffParts | null {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateText.trim());
  const timeMatch = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(timeText.trim());
  if (!dateMatch || !timeMatch) return null;

  const [, yearText, monthText, dayText] = dateMatch;
  const [, hourText, minuteText, meridiemText] = timeMatch;
  if (!yearText || !monthText || !dayText || !hourText || !minuteText || !meridiemText) return null;

  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour12 = Number(hourText);
  const minute = Number(minuteText);
  if (hour12 < 1 || hour12 > 12 || minute < 0 || minute > 59) return null;

  const hour = hour12 % 12 + (meridiemText.toUpperCase() === 'PM' ? 12 : 0);

  // Validate the calendar date against a UTC construction first — Feb 30 must be
  // rejected before we start converting zones.
  const probe = new Date(Date.UTC(year, month - 1, day, hour, minute));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) return null;

  /**
   * **Delegates rather than converting, so the two paths cannot disagree.** This function ran
   * `zonedWallTimeToUtc` directly, which meant the typed screen — the one actually mounted
   * today — silently scheduled 01:30 for a Detroit-nonexistent 02:30 while the picker seam
   * refused it. Raised by Codex New: one rule expressed twice is CN-16's shape, and here the
   * copy was the live path.
   *
   * The syntax and calendar checks above stay: they answer "is this typing a date at all",
   * which a picker never has to ask. This answers "does that wall time exist at the pitch",
   * which both paths must.
   */
  const parts = { year, month, day, hour, minute };
  // Refuses an hour the squad's zone skips, so the typed path and the picker agree.
  return kickoffIsoFromParts(parts, timeZone) === null ? null : parts;
}

/**
 * Whether the server-authorized controller may still call this ball off, and what to warn them about.
 *
 * **Mirrors `assertCancellationAllowed` in `apps/web/src/server/qstash/service.ts` rather
 * than inventing a parallel rule.** The server refuses a `draft` — telling you to discard it
 * instead — and refuses `live`, `completed` and `settled` outright. CV-24 found the mock had
 * drifted from exactly those two cases and closed it; a screen that offers a control the
 * server will refuse reopens the same gap from the UI side, which this board has caught
 * before as "hiding a button is not authorization" pointed the other way.
 *
 * Returns `null` when the control should not be shown at all. A disabled cancel button is
 * worse than an absent one: F-2 established that a permanently disabled control reads as
 * broken, and here it would also invite the question "why can't I?" at the moment the answer
 * no longer matters.
 */
export function cancelAvailability(
  status: MatchSummary['status'],
  canCancelMatch: boolean,
  confirmedCount: number,
): { warning: string } | null {
  if (!canCancelMatch) return null;
  // `cancelled` is excluded because there is nothing left to do, not because it would fail:
  // the server treats a repeat as idempotent, which is right for a double-tap and pointless
  // as a button.
  if (status !== 'filling' && status !== 'locked' && status !== 'at_risk') return null;
  return {
    // Names the people affected, because that is the part a host cannot see from this screen
    // and the reason this action is not like the others. `confirmedCount` includes the host.
    warning: confirmedCount > 1
      ? `This calls the ball off for all ${confirmedCount} confirmed players. It cannot be undone.`
      : 'This calls the ball off. It cannot be undone.',
  };
}

/**
 * Whether this viewer gets guest controls: the server's `canManageGuests`, with `isHost` as a floor.
 *
 * The floor covers an app update that reaches phones before the server that sends the flag: the
 * schema reads a missing flag as `false`, which would take Approve away from the caller, who has
 * always had it. The server repeats the authority check on every decision either way.
 */
export function viewerCanManageGuests(viewer: { canManageGuests?: boolean; isHost: boolean }): boolean {
  return viewer.canManageGuests === true || viewer.isHost;
}

/**
 * Whether the server-authorized viewer may approve a pending guest right now.
 *
 * **Mirrors `decideGuestApproval` in `apps/web/src/server/match/guest.ts`.** That function
 * refuses a viewer without guest-management authority, a `cancelled` match, and
 * `completed`/`settled` ones; it treats an
 * already-verified guest as a no-op. Capacity limits the pitch rather than approval; overflow
 * remains confirmed on the player's own squad bench.
 *
 * Scoped to `web_guest` for the same reason the server's query is: a member is not a pending
 * guest, and approving one through this path would be a different operation wearing this
 * one's name.
 *
 * The capacity object stays in the installed caller contract, but no longer gates approval.
 */
export function canApproveGuest(
  status: MatchSummary['status'],
  canManageGuests: boolean,
  player: Pick<MatchPlayer, 'source' | 'isVerified'>,
  _capacity: { maxPlayers: number | null; confirmed: number; usesWaitlist: boolean },
): boolean {
  if (!canManageGuests) return false;
  if (status === 'cancelled' || status === 'completed' || status === 'settled') return false;
  if (player.source !== 'web_guest' || player.isVerified) return false;
  return true;
}

/** The client mirror of `decideGuestRejection`; only authorized pending requests get a control. */
export function canRejectGuest(
  status: MatchSummary['status'],
  canManageGuests: boolean,
  player: Pick<MatchPlayer, 'source' | 'isVerified'>,
): boolean {
  return canManageGuests &&
    status !== 'cancelled' &&
    status !== 'completed' &&
    status !== 'settled' &&
    player.source === 'web_guest' &&
    !player.isVerified;
}

/**
 * **What the squad reads under a name when somebody says they are on the way — #273.**
 *
 * Two forms, because a promise and a lapsed promise are different facts and the person reading
 * this is deciding whether to keep waiting:
 *
 * - **Still standing:** `On my way · 10 min`. The answer as given.
 * - **Lapsed:** `Said 10 min, 22 min ago`. Unflattering and true.
 *
 * **It does not vanish on expiry, and that is the decision in this function.** A disappeared
 * promise is indistinguishable from never having answered, so hiding it would quietly convert
 * "told us and did not come" into "said nothing" — flattering the one player it describes at the
 * expense of the ten deciding whether to start without them. The dimmed markers on the pitch make
 * the same trade for the same reason.
 *
 * Returns `null` once they arrive: `playerHasArrived` is then the whole story, and a stale ETA
 * under the name of somebody standing on the pitch is noise.
 */
export function arrivalStatusLabel(
  player: Pick<MatchPlayer, 'onMyWayAt' | 'onMyWayEtaMin' | 'checkedInAt' | 'attendance'>,
  now: Date,
): string | null {
  if (playerHasArrived(player)) return null;
  if (!player.onMyWayAt || !player.onMyWayEtaMin) return null;
  if (onMyWayIsPending(player, now)) return `On my way · ${player.onMyWayEtaMin} min`;
  const elapsedMin = Math.floor((now.getTime() - new Date(player.onMyWayAt).getTime()) / 60_000);
  return elapsedMin >= 60
    ? `Said ${player.onMyWayEtaMin} min, over an hour ago`
    : `Said ${player.onMyWayEtaMin} min, ${elapsedMin} min ago`;
}
