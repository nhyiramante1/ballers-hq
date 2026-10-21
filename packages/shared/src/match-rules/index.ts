import { MATCH_STATUS, type Attendance, type MatchStatus, type Rsvp } from "../types";
import { RATING_WINDOW_MS } from '../types';

/** Owner rule: the kickoff minute is on time; late starts exactly at kickoff + 60 seconds. */
export const LATE_AFTER_MS = 60_000;
export const FULL_TIME_UNDO_MS = 5 * 60_000;

export function fullTimeAttribution(match: { endedAt?: string | null;
  endedBy?: { displayName: string; automatic: boolean } | null; squad: { timezone: string } }): string | null {
  if (!match.endedAt || !Number.isFinite(Date.parse(match.endedAt))) return null;
  const time = new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit", timeZone: match.squad.timezone })
    .format(new Date(match.endedAt));
  return match.endedBy?.automatic ? `Automatically ended at ${time}`
    : match.endedBy ? `Ended by ${match.endedBy.displayName} at ${time}` : `Full time at ${time}`;
}

export function checkInAttendance(kickoffAt: Date, checkedInAt: Date): "present" | "late" {
  return checkedInAt.getTime() >= kickoffAt.getTime() + LATE_AFTER_MS ? "late" : "present";
}

/**
 * Typed as `MatchStatus[]` rather than `string[]` so a typo here is a compile error.
 *
 * As `readonly string[]` this list accepted any string, and every entry that does not
 * match a real status silently *opens* that status: `"cancelledd"` would leave `cancelled`
 * absent from the closed set, and a cancelled match would start accepting RSVPs, guest
 * tap-ins and roles across every caller at once. That is the whole point of the
 * consolidation working against it — one declaration now stands behind four client call
 * sites, the server and the mock, so a single mistyped character reaches all of them
 * rather than one.
 *
 * `.includes()` works exactly the same on the narrower type; nothing was bought by the
 * wider one.
 */
const CLOSED_STATUSES: readonly MatchStatus[] = ["draft", "cancelled", "completed", "settled"];

/**
 * Nothing left to do on this match, so it is not "upcoming" in any sense — CV-64.
 *
 * **This existed twice before it existed once**, and both copies knew it. `isFinished` in
 * `apps/mobile/src/view-models/match.ts` and the private one in
 * `apps/web/src/view-models/home.ts` carried identical bodies, and `orderMatches`' own docblock
 * said the matching name was "so the next person sees there are two". Seeing them was never the
 * problem.
 *
 * **It is the rule that empties the only list surface in the product**, which is what made two
 * copies worth removing now rather than eventually. CV-52's diagnostic established that this
 * predicate — running twice on the clients and never on the server — is the whole of why a
 * finished match leaves the app. Whatever is decided about where finished matches go gets
 * implemented against this declaration, and a second copy is how half a decision ships.
 *
 * ## What it is not
 *
 * **Do not reuse this for "show it in Recent".** It bundles three statuses that want different
 * treatment: `completed` has a rating window and a vouching correction path open, `settled` is
 * archival, and `cancelled` has nothing to do at all. A section predicate built on this one
 * inherits a grouping that was only ever right for *hiding* things.
 *
 * Distinct from {@link acceptsMatchActions}, which also refuses `draft`: an unpublished match is
 * not finished, it has not started.
 */
export function isFinished(status: MatchStatus): boolean {
  return status === "completed" || status === "settled" || status === "cancelled";
}

/**
 * Shows in the "Recent" section on home — CV-52 step 2.
 *
 * **`completed` only, and deliberately not {@link isFinished}.** That predicate bundles three
 * statuses whose only shared property is that they are over, which was the right grouping for
 * *hiding* things and the wrong one for showing them: `settled` is archival, and `cancelled` has
 * nothing to rate, vouch for, or look at.
 *
 * **The status is the time window, which is why no cutoff is invented here.** A match is
 * `completed` from its end until the scheduled reveal flips it to `settled`, held by
 * `RATING_WINDOW_MS` on the reveal's own schedule. So "recent" means exactly "still has
 * something you can do about it": CV-37's rating window is open, and CV-35's vouching correction
 * closes at `settled`. A date comparison here would be a second, weaker copy of a deadline the
 * lifecycle already enforces, and it would drift the first time the window changed.
 *
 * **If `settled` is ever added, that stops being true and a real cutoff becomes necessary** —
 * `settled` has no end. That is the moment to come back to this docblock, not to quietly widen
 * the predicate.
 */
export function isRecentlyPlayed(status: MatchStatus): boolean {
  return status === "completed";
}

/**
 * How long a played match stays on the home screen — CV-52, and **it is a real cutoff because
 * the status alone turned out not to be one.**
 *
 * An earlier version of this module argued that `completed` *was* the window, since the
 * scheduled reveal flips it to `settled` after `RATING_WINDOW_MS`. **That is false for any match
 * created before the reveal shipped.** `matches.ratings_reveal_at` is written only at creation
 * (`match/service.ts`), and `scheduleRatingReveal` returns `not_configured` and does nothing when
 * it is null — so those matches never reveal, never reach `settled`, and derive `completed`
 * permanently. Without a bound here, every historical match a squad ever played would sit in
 * "Recent" forever.
 *
 * **48 hours: the rating window, plus a match, plus room.** It is measured from kickoff
 * rather than from match end because `MatchSummary` carries `kickoffAt` and not a duration, and
 * a bound that has to be right to the minute would be the wrong kind of precision for deciding
 * whether to draw a list.
 */
export const RECENT_WINDOW_MS = 48 * 60 * 60_000;

/** Location can change once a match is called, until full time (recorded, or the scheduled end). #318 */
export function canChangeMatchVenue(match: {
  status: MatchStatus; kickoffAt: string; durationMin: number; endedAt?: string | null;
}, now = new Date()): boolean {
  return !['draft', 'cancelled', 'completed', 'settled'].includes(match.status) &&
    now.getTime() < (match.endedAt ? Date.parse(match.endedAt)
      : Date.parse(match.kickoffAt) + match.durationMin * 60_000);
}

/**
 * Whether a match belongs in "Recent": played, and played recently enough to still be about you.
 *
 * **Both halves are load-bearing and they fail differently.** The status half is the product
 * decision — `settled` is archival and `cancelled` has nothing to do. The time half is the
 * defensive one, and it exists because the status half depends on a reveal that may never have
 * been scheduled. Drop the status check and Recent fills with cancelled matches; drop the time
 * check and it fills with every match a squad has ever played.
 */
export function showsInRecent(
  match: { status: MatchStatus; kickoffAt: string },
  now: Date,
): boolean {
  if (!isRecentlyPlayed(match.status)) return false;
  const age = now.getTime() - new Date(match.kickoffAt).getTime();
  return age >= 0 && age <= RECENT_WINDOW_MS;
}

/**
 * The one answer to "will the server accept an action on a match in this state".
 *
 * **This existed three times before it existed once.** `acceptsActions` in
 * `apps/mobile/src/view-models/match.ts`, `acceptsGuestTapIn` in
 * `apps/web/src/view-models/public-match.ts`, and `authedMatchSummary`'s `answerable` in
 * `apps/web/src/view-models/authed-match.ts` each carried their own copy of the same four
 * status names, and `assertGuestTapInAllowed` on the server carried a fourth. Both client
 * copies documented the duplication in their own docblocks and declined to fix it, because
 * `packages/shared` belongs to neither lane; the owner cleared it on 2026-08-16.
 *
 * The duplication was not theoretical. CV-33 and CV-34 were both a client copy of a server
 * rule drifting from it, in opposite directions. The probe on 2026-08-16 then showed the
 * drift is undetectable from the client side alone: mutating the *server* rule left the
 * mobile and web list-based tests passing, because a list can only restate what the
 * implementation it sits next to already believes. One declaration removes the class
 * rather than adding another test that watches for it.
 *
 * ## What the rule is
 *
 * A match accepts actions unless it is unpublished or over. `draft` has not been called
 * yet, `cancelled` was called off, `completed` and `settled` have been played.
 *
 * **`live` is open, deliberately.** The server allows an RSVP right up to `matchEndsAt`
 * — `decideRsvp` refuses nothing until then — because somebody realising at kickoff that
 * they cannot make it should still be able to say so. That frees a place for the waitlist,
 * where silence reads as a no-show instead. CV-34 was this exact status being closed on
 * the web screen while mobile allowed it on the same match at the same instant.
 *
 * ## What this is not
 *
 * It answers a question about *status* only. `decideRsvp` decides over facts — kickoff,
 * duration, cancellation, fullness — and is the authority; this agrees with it about the
 * window and knows nothing about capacity or who the viewer is. Callers that need those
 * still ask the server. A test in `apps/web` binds this to `decideRsvp` so the two cannot
 * drift, which is the check that survives a status being added later.
 */
/**
 * When a match is scheduled to be over. Sharing, ratings and status use this instant.
 * Lineup editing, check-in and new attendance jobs use the twenty-minute grace deadline.
 *
 * **Written down once because it was already written down four times.** `check-in.ts` computed
 * `closesAt`, `reminders` computed `attendance_close`, and `mock` computed it twice — all the same
 * expression, none of them able to tell if another drifted. A rule that decides whether somebody
 * can still change the teams should not be re-derived per caller.
 *
 * This remains the advertised end. A recorded final whistle is passed separately to the grace
 * helpers below so old matches and old clients retain this fallback.
 */
/** Reservation and forgotten-match safety limit; Full time can end a match earlier. */
export const OPEN_MATCH_CAP_MIN = 180;

export function matchScheduledEnd(kickoffAt: Date, durationMin: number): Date {
  return new Date(kickoffAt.getTime() + durationMin * 60_000);
}

/**
 * True once a match has ended: at a recorded full time, else its scheduled end. Lineup writes use
 * `isPastLineupClose` instead.
 */
export function isPastScheduledEnd(
  now: Date,
  kickoffAt: Date,
  durationMin: number,
  endedAt?: Date | null,
): boolean {
  return now >= (endedAt ?? matchScheduledEnd(kickoffAt, durationMin));
}

/** Owner-approved extension shared by lineup, check-in and newly scheduled attendance close. */
export const LINEUP_GRACE_MS = 20 * 60_000;

export function lineupClosesAt(
  kickoffAt: Date,
  durationMin: number,
  endedAt?: Date | null,
): Date {
  return new Date((endedAt ?? matchScheduledEnd(kickoffAt, durationMin)).getTime() + LINEUP_GRACE_MS);
}

export function isPastLineupClose(
  now: Date,
  kickoffAt: Date,
  durationMin: number,
  endedAt?: Date | null,
): boolean {
  return now >= lineupClosesAt(kickoffAt, durationMin, endedAt);
}

/** #296: a controller may correct the recorded sides until the rating deadline, never after reveal. */
export function controllerLineupClosesAt(match: {
  kickoffAt: Date; durationMin: number; endedAt?: Date | null;
  ratingsRevealAt?: Date | null; ratingsRevealedAt?: Date | null; status: string;
}): Date | null {
  if (["draft", "cancelled", "settled"].includes(match.status) || match.ratingsRevealedAt) return null;
  return match.ratingsRevealAt ?? new Date((match.endedAt ?? matchScheduledEnd(match.kickoffAt, match.durationMin)).getTime() + RATING_WINDOW_MS);
}

export function acceptsMatchActions(status: MatchStatus): boolean {
  return !CLOSED_STATUSES.includes(status);
}

export type SquadRosterSideState = {
  homeSquadId: string;
  awaySquadId: string | null;
  opponentStatus: "pending" | "accepted" | "declined" | null;
};

export type SquadRosterSideResolution =
  | { ok: true; squadId: string | null }
  | { ok: false; reason: "closed" | "unavailable" | "ambiguous" | "invalid" };

/**
 * Resolves the immutable roster side for every Slice 3 ingress path.
 *
 * Ordinary matches keep the legacy null side. A pending challenge can only acquire home
 * players; an accepted challenge can acquire either persisted side; a declined challenge
 * acquires nobody. `availableSquadIds` is deliberately supplied by the caller because its
 * meaning differs by ingress: active memberships for RSVP, controlled squads for host-add,
 * and the public choices for a guest tap-in.
 */
export function resolveSquadRosterSide(
  state: SquadRosterSideState,
  requestedSquadId: string | undefined,
  availableSquadIds: readonly string[],
): SquadRosterSideResolution {
  if (state.awaySquadId === null) {
    return requestedSquadId === undefined
      ? { ok: true, squadId: null }
      : { ok: false, reason: "invalid" };
  }

  const eligible = state.opponentStatus === "pending"
    ? [state.homeSquadId]
    : state.opponentStatus === "accepted"
      ? [state.homeSquadId, state.awaySquadId]
      : [];
  if (eligible.length === 0) return { ok: false, reason: "closed" };

  const available = [...new Set(availableSquadIds)].filter((id) => eligible.includes(id));
  if (requestedSquadId !== undefined) {
    return eligible.includes(requestedSquadId) && available.includes(requestedSquadId)
      ? { ok: true, squadId: requestedSquadId }
      : { ok: false, reason: "invalid" };
  }
  if (available.length === 0) return { ok: false, reason: "unavailable" };
  if (available.length > 1) return { ok: false, reason: "ambiguous" };
  return { ok: true, squadId: available[0] ?? null };
}

/**
 * Exported so sweep tests iterate the whole domain rather than a literal list. A status
 * added to `MATCH_STATUS` arrives in every test that uses this without anyone remembering
 * to widen an array — the case a hardcoded list cannot cover, and the one most likely to
 * be missed.
 */
export const ALL_MATCH_STATUSES: readonly MatchStatus[] = MATCH_STATUS;

/**
 * The two fields the confirmed rules read, and nothing else.
 *
 * Structural rather than an import of `MatchPlayer`, so the server's `PlayerFacts`, the
 * mock's roster rows, a raw `matchPlayers` row from Drizzle and mobile's contract player all
 * satisfy it without a cast or a mapping step. This module stays free of `../contract` for
 * the same reason `AttendanceRow` is generic.
 *
 * `rsvp` is `Rsvp`, not `string`. Two of the copies this replaced took `string`, which
 * accepts every typo silently and — since anything unrecognised reads as "does not count" —
 * fails by quietly *removing* somebody from the count that decides whether a match is on.
 */
export type ConfirmablePlayer = { rsvp: Rsvp; isVerified: boolean; arrangedArrivalAt?: unknown; checkedInAt?: unknown };

/** The two fields that answer "is this player at the pitch", and nothing else. */
export type ArrivablePlayer = { checkedInAt: unknown; attendance: Attendance };

/**
 * **Whether this player has turned up, by either of the two ways that can be true — #273.**
 *
 * Checking in writes `checked_in_at`. **A vouch written before #271 did not** — it set
 * `attendance` to `present` and left the timestamp null, which is why the arrival-nudge filter,
 * testing only the timestamp, kept asking players the squad had already vouched for where they
 * were every ten minutes.
 *
 * **#271 has since landed and a vouch now writes `checked_in_at` too**, so for anything vouched
 * from here the timestamp alone would do. The `attendance` half stays because the rows written
 * before that change still have a null timestamp — `repair-vouch-arrivals` backfills the ones it
 * can reach, and a predicate that depends on a repair having run is a predicate that fails
 * quietly on whatever the repair missed. Undoing a vouch sets `no_show` and clears the timestamp,
 * so both halves agree that the player is not here and the nudges correctly resume.
 *
 * `late` counts as arrived: it is the attendance value for somebody who came after kickoff, which
 * makes them the *most* likely to still be receiving nudges.
 *
 * ## Why it lives here
 *
 * Three surfaces need this one answer and they must never disagree: the server's recipient filter
 * decides who is asked, the arrived count inside the push says how many are already there, and
 * the formation pitch dims the ones who are not. Two copies of that rule means a notification
 * telling six people that seven are waiting while chasing one of the seven, or a pitch showing a
 * player as absent to the same squad the server has stopped asking about. `countsAsConfirmed`'s
 * docblock above is the precedent and the warning: a client transcription of a server rule drifted
 * twice in one week.
 *
 * `checkedInAt` is `unknown` rather than `Date | null` on purpose. The server holds a `Date`, the
 * contract hands the client an ISO string, and the mock uses both — so the structural type takes
 * whatever each has and the rule only ever asks whether it is absent.
 */
export function playerHasArrived(player: ArrivablePlayer): boolean {
  const checkedIn = player.checkedInAt !== null && player.checkedInAt !== undefined;
  return checkedIn || player.attendance === "present" || player.attendance === "late";
}

/** The pair written by "on my way". Either both are set or neither is; the check enforces it. */
export type OnMyWayPlayer = {
  onMyWayAt?: string | Date | null;
  onMyWayEtaMin?: number | null;
};

/**
 * When the promise runs out, or `null` if none was made — #273.
 *
 * Derived rather than stored, so the stated ETA stays the thing the squad is shown and the expiry
 * cannot drift from it. Accepts a string or a `Date` for the same reason `playerHasArrived` takes
 * `unknown`: the server holds a `Date` and the contract hands the client an ISO string.
 */
export function onMyWayExpiresAt(player: OnMyWayPlayer): Date | null {
  if (!player.onMyWayAt || !player.onMyWayEtaMin) return null;
  const said = player.onMyWayAt instanceof Date ? player.onMyWayAt : new Date(player.onMyWayAt);
  if (Number.isNaN(said.getTime())) return null;
  return new Date(said.getTime() + player.onMyWayEtaMin * 60_000);
}

/**
 * **Whether a player's "on my way" is still standing — the rule that pauses the nudges.**
 *
 * The owner's instruction is that "on my way" pauses the asking *until the ETA passes*, so this
 * is deliberately not "did they ever say it". Somebody who promised five minutes half an hour ago
 * has stopped answering, and the whole point of #273 is that those people get asked again.
 *
 * **At the expiry instant exactly, the promise is over.** Stated here rather than left to a `<`
 * versus `<=` at two call sites, because the nudge filter and the match screen must agree on the
 * boundary — one showing "on my way" while the other has resumed chasing them is the kind of
 * disagreement a squad notices and nobody can explain.
 */
export function onMyWayIsPending(player: OnMyWayPlayer, now: Date): boolean {
  const expiresAt = onMyWayExpiresAt(player);
  return expiresAt !== null && now.getTime() < expiresAt.getTime();
}

/**
 * A roster row that occupies one of the places — CN-16.
 *
 * **This existed in 20 places before it existed once**, and it was 17 the morning before
 * that: every feature merged on 2026-08-16 added a copy. That growth is the reason this is
 * the row on the gap register that gets more expensive while nobody touches it, and the
 * reason it is worth a module entry rather than a local helper in whichever file noticed.
 *
 * ## What the rule is
 *
 * **A conditional pledge counts, and that is the whole assurance contract.** "I'm in if we
 * hit 10" has to be worth as much as "I'm in", or nobody is relieved of the risk of being
 * the only one who turns up — the sentence this product exists to make true. `waitlist` does
 * not count: the intent is recorded and promotion is automatic, but no place is held, and
 * counting it would let a full match report itself as fuller than its cap.
 *
 * **Verification is the second half.** A `web_guest` is unverified until a host approves
 * them, so they are somebody who *asked* to come. Folding them into the headline would tell
 * eleven people a match is on when the eleventh is a stranger the host has not looked at.
 * They are counted separately by {@link guestsPendingCount}, never added in.
 *
 * ## Why it lives here and not next to the server
 *
 * The canonical copy was `countsAsConfirmed` in `apps/web/src/server/match/state.ts`, which
 * mobile cannot import — so `hostHandoffCandidates` carried its own transcription and said so
 * in its own docblock, exactly as `acceptsActions` and `acceptsGuestTapIn` did before
 * `acceptsMatchActions` replaced them. **The name is kept** rather than improved on: a dozen
 * comments across both apps and the mock already refer to `countsAsConfirmed` by name, and
 * renaming the rule at the moment of consolidating it would strand every one of them.
 *
 * CV-33 and CV-34 are what a transcription costs — a client copy of a server rule drifting
 * from it, in opposite directions, twice in one week. Here the drift risk is sharper than a
 * refused tap: the count is what `deriveStatus` locks a match on, so two copies disagreeing
 * means the phone says a match is on and the server does not.
 */
export function countsAsConfirmed(player: ConfirmablePlayer): boolean {
  return player.isVerified && rsvpCountsAsConfirmed(player.rsvp) && !(player.arrangedArrivalAt != null && player.checkedInAt == null);
}

/**
 * The vocabulary half of {@link countsAsConfirmed}, for the callers that hold an answer
 * rather than a roster row — a submitted `rsvp` being validated before it is written, or a
 * viewer's own answer where verification is not in question.
 *
 * Separate so those callers stop writing the pair of literals out, and defined *underneath*
 * this one rather than beside it: an answer that stops counting has to stop counting in both
 * places at once, and one declaration is what guarantees that.
 *
 * Accepts `null` and `undefined` because two real callers hold exactly that — a viewer who
 * has not answered, and `find` on a roster that may not contain them. Both mean "no", and
 * making each caller guard first is how a `?.` turns into a fifth copy.
 */
export function rsvpCountsAsConfirmed(rsvp: Rsvp | null | undefined): boolean {
  return rsvp === "in" || rsvp === "conditional";
}

/**
 * Somebody who asked to come and has not been approved — the complement of
 * {@link countsAsConfirmed} over the same answers, not "everybody else".
 *
 * An `out` guest is not pending anything, so this is deliberately not `!countsAsConfirmed`,
 * which would sweep them in along with the waitlist.
 */
export function isPendingGuest(player: ConfirmablePlayer): boolean {
  return !player.isVerified && rsvpCountsAsConfirmed(player.rsvp);
}

/** The number the threshold is measured against, and the one a cap is compared to. */
export function confirmedCount(players: readonly ConfirmablePlayer[]): number {
  return players.filter(countsAsConfirmed).length;
}

/** Reported beside the headline count, never folded into it. */
export function guestsPendingCount(players: readonly ConfirmablePlayer[]): number {
  return players.filter(isPendingGuest).length;
}

export type AddPlayerAvailability = {
  /** Kept for installed callers; new writes never create waitlist rows. */
  willWaitlist: boolean;
  /** Every match keeps the player confirmed and places overflow beyond its pitch cap on the bench. */
  willBench: boolean;
};

/**
 * Whether the host may add somebody who is not on the app, and what will happen if they do.
 *
 * **Lives here rather than in a view-model so it can be bound to the server rule instead of
 * transcribed.** `decideAddPlayer` is in `apps/web/src/server/match/add-player.ts`, which
 * mobile cannot import — the exact situation that produced CV-33 and CV-34, where a screen
 * kept its own copy of a server rule and the two drifted in opposite directions. A test in
 * `apps/web` asserts this agrees with `decideAddPlayer` across every status, in both
 * directions, which a list of statuses could never do.
 *
 * **`null` means do not render the control at all**, matching `cancelAvailability`'s
 * convention on mobile. A disabled control reads as broken — F-2 settled that here — and a
 * host who is not the host has no use for the answer.
 *
 * **Fullness does not hide the control.** `decideAddPlayer` confirms overflow and the lineup
 * places it on the relevant bench, so the host is told what the add will do.
 */
export function addPlayerAvailability(args: {
  status: MatchStatus;
  isHost: boolean;
  maxPlayers: number | null;
  confirmed: number;
  usesWaitlist?: boolean;
  attendanceOpen?: boolean;
}): AddPlayerAvailability | null {
  if (!args.isHost) return null;
  if (!acceptsMatchActions(args.status) && !(args.status === "completed" && args.attendanceOpen === true)) return null;
  const pastPitchMax = args.maxPlayers !== null && args.confirmed >= args.maxPlayers;
  return {
    willWaitlist: false,
    willBench: pastPitchMax,
  };
}

export type AttendanceTone = "default" | "warning";

/**
 * Generic over the player, so this can stay free of `../contract` like the rest of this
 * module while each surface keeps its own fully-typed row to render — mobile needs
 * `avatarUrl`, web needs `displayName`, and neither has to cast to get it back.
 */
export type AttendanceRow<P> = {
  player: P;
  label: string;
  tone: AttendanceTone;
  /** `canVouchForPlayer` for this row, so no caller re-derives the permission. */
  canVouch: boolean;
  /** Server-stated reversal of an active vouch for its author or the host. */
  canUndoVouch: boolean;
  vouchedBy: { userId: string; displayName: string; at?: string } | null;
};

export type AttendanceReview<P> = {
  /** Only players with a recorded attendance. `unknown` is a non-answer, not a verdict. */
  rows: AttendanceRow<P>[];
  /** How many were never marked, so a screen can say so instead of implying nobody was. */
  unrecorded: number;
  /** `completed` accepts vouches; `settled` is the record closed. */
  isOpen: boolean;
  /** Null when nothing was recorded at all — there is no aggregate to state. */
  summary: string | null;
};

/** `unknown` is excluded by construction: it means nothing was recorded, not that nothing happened. */
const ATTENDANCE_LABEL: Record<Exclude<Attendance, "unknown">, string> = {
  present: "Played",
  late: "Played · arrived late",
  no_show: "Marked absent",
};

/**
 * What happened, and the only route to correcting it — CV-35.
 *
 * **`adjudicateNoShows` marks people absent automatically, and vouching is the only way to
 * undo a wrong mark.** The server side has been live and tested since before anything could
 * call it; until this, no screen displayed attendance at all, so the product could damage
 * somebody's show rate — the number the whole assurance model rests on — and offer them no
 * way to contest it. That is why this leads the gap register.
 *
 * **It also makes an existing sentence true.** The mobile `closedCopy` tells the reader of
 * every finished match that "what happened is recorded above", and nothing was recorded
 * above. The copy described this surface before it existed.
 *
 * **Here rather than in a view-model, for the reason `rsvpBadge` is here.** Both surfaces
 * need the same record and the same correction, and this file already holds the shared
 * ladder of labels and tones. CN-16 is on the board because the confirmed-count predicate
 * went from 17 copies to 20 in a single day; a second copy of this would be the shape that
 * row is about, written knowingly.
 *
 * **Roster order is kept, and absences are deliberately not sorted to the top.** The owner
 * ruled on 2026-08-13 that grouping the squad screen under headings like "SOMETIMES MISSES"
 * was a callout even where the information was symmetric — these are real friends who all
 * see this screen. Ordering by outcome rebuilds that ranking with the labels removed, so the
 * aggregate lives in `summary`, which names nobody, and the row stays where the person is.
 * The vouch control belongs on the row for the same reason: whoever can correct a mark is
 * already looking at the person it belongs to.
 *
 * **`unrecorded` is counted rather than returned as rows of "Unknown".** A match that never
 * locked leaves every player unmarked — `adjudicateNoShows` returns early on
 * `lockedAt === null` — and a column of "Unknown" against twelve names states a verdict on
 * each of them that nobody reached. Callers should say how many were not recorded and say
 * nothing about *why*: a client cannot distinguish "never locked" from "attendance close has
 * not run yet", and this codebase has paid for asserting causes it could not see.
 *
 * Returns null before `completed`, where there is nothing to review, and on `cancelled`,
 * where nothing happened to review.
 */
export function attendanceReview<P extends {
  userId: string | null;
  attendance: Attendance;
  canVouchAttendance?: boolean;
  canUndoAttendanceVouch?: boolean;
  attendanceVouchedBy?: { userId: string; displayName: string; at?: string } | null;
}>(args: {
  status: MatchStatus;
  players: readonly P[];
  isHost: boolean;
  /** The viewer's own check-in, which is what entitles a non-host to vouch. */
  hasCheckedIn: boolean;
  viewerId: string | null;
}): AttendanceReview<P> | null {
  if (args.status !== "completed" && args.status !== "settled" && args.status !== "live") return null;

  const rows: AttendanceRow<P>[] = [];
  let unrecorded = 0;
  let played = 0;
  let absent = 0;

  for (const player of args.players) {
    if (player.attendance === "unknown") {
      // A confirmed player who joined after the lock is never marked absent; when the server says
      // they can be vouched for, list them so the vouch is reachable (owner, 2026-10-14).
      if (player.canVouchAttendance === true) {
        rows.push({
          player,
          label: "Not checked in",
          tone: "warning",
          canVouch: true,
          canUndoVouch: false,
          vouchedBy: null,
        });
      }
      unrecorded += 1;
      continue;
    }
    if (player.attendance === "no_show") absent += 1;
    else played += 1;

    rows.push({
      player,
      label: ATTENDANCE_LABEL[player.attendance],
      tone: player.attendance === "no_show" ? "warning" : "default",
      canVouch: player.canVouchAttendance ?? canVouchForPlayer({
        status: args.status,
        isHost: args.isHost,
        /**
         * **The null check is the point, not defensiveness.** A `host_added` row has no
         * `userId`, and neither does a viewer whose identity has not loaded — `null === null`
         * would make every accountless player "self" and silently withdraw the control from
         * the host who added them. They cannot currently be marked absent at all (CB-30
         * excludes `host_added` from adjudication), so this guards a path that should stay
         * unreachable rather than one that fires today.
         */
        isSelf: player.userId !== null && player.userId === args.viewerId,
        reporterCheckedIn: args.hasCheckedIn,
        subjectAttendance: player.attendance,
      }),
      canUndoVouch: player.canUndoAttendanceVouch === true,
      vouchedBy: player.attendanceVouchedBy ?? null,
    });
  }

  return {
    rows,
    unrecorded,
    isOpen: args.status === "completed" || args.status === "live",
    // No "· 0 marked absent". A zero is still the sentence naming the bad outcome, printed
    // on every match where it did not happen.
    summary: rows.length === 0
      ? null
      : absent === 0 ? `${played} played` : `${played} played · ${absent} marked absent`,
  };
}

export type RsvpTone = "in" | "conditional" | "waitlist" | "unanswered" | "out";

export type RsvpBadge = {
  label: string;
  tone: RsvpTone;
  /**
   * The state the screen wants the reader to move toward. Exactly one tone carries it, and
   * it is `unanswered` rather than `in`: a reader already in needs no encouragement, and
   * joining is the single most important action in the product.
   */
  nudge: boolean;
};

/**
 * The viewer's own answer, as a badge on the card.
 *
 * **Lives here rather than in a view-model because both surfaces need the same ladder.**
 * The wording already existed three times — `viewerRsvpCopy` on web, `rsvpCopy` in the
 * mobile view-model, and a private `rsvpLabel` inside the mobile `MatchCard` — which is the
 * duplication CN-16 tracks, arriving again in a new place. A badge that means one thing on
 * the phone and another on the web is worse than either.
 *
 * **The badges exist because the section heading used to carry this meaning.** The screen
 * said "N balls you haven't answered" over a list that was unanswered by construction, so
 * the answer never had to appear on a card. A single upcoming list dissolves that heading,
 * and without a badge the state most worth acting on would become the only unlabelled one.
 *
 * **The tones are a ladder, not a palette.** The visual reward increases toward a firm
 * commitment, which is what "encourage people to lock in" has to mean if it is to mean
 * anything beyond a colour: `in` is the only filled badge, and `conditional` sits
 * deliberately adjacent to it as an outline, because a conditional pledge *is* one step
 * short of in rather than a different kind of thing.
 *
 * **`waitlist` is amber and never green.** The person tapped in on a full match, so the
 * intent is recorded but no place is held. Green would tell them they have a place they do
 * not, and manufactured confidence is the exact failure this product exists to remove.
 *
 * **`out` is muted, and that is a decision rather than a leftover.** Saying no is meant to
 * be a clean act — the drop-out rules exist to make it one — so the card states the answer
 * back and does not argue with it.
 */
/**
 * The badge a match row should carry, which is **not always about what you answered**.
 *
 * `rsvpBadge` maps an RSVP and nothing else, so a `completed` match in Recent read **"You're
 * in"** about a game that had already finished — an intention stated in the present tense about
 * the past. Found on a device once CV-52 gave finished matches somewhere to appear; before that
 * they left the product and the rule was never wrong out loud.
 *
 * ## Why this says "Played" and never "Marked absent"
 *
 * **`MatchSummary`'s viewer block carries `rsvp` and `hasCheckedIn`, not `attendance`.** Adding
 * attendance means amending a frozen `contract.ts`, and the asymmetry of what can be inferred
 * makes that unnecessary for the honest half: **checked in implies you played**, while *not*
 * checked in means `no_show` **or** simply never recorded — `ATTENDANCE_LABEL` excludes
 * `unknown` for the same reason.
 *
 * So a finished match states the fact it has and stays silent otherwise. **Silence is the
 * correct output here**, not a gap to fill later: telling somebody they were absent on the
 * strength of a missing check-in would damage the one number this product stakes itself on.
 *
 * **That upgrade has now happened — CV-78.** The viewer block carries `attendance`, so the three
 * truthful labels are reachable and **silence means genuinely unrecorded and nothing else**. It
 * previously covered three unrelated states: never answered, said out, and said in without
 * checking in. `no_show` takes the `out` tone rather than `in`, because it is not good news and
 * should not be coloured like it.
 */
/**
 * Whether a roster row can open a profile — CV-82.
 *
 * **A guest has no profile to open.** `MatchPlayer.userId` is null for web guests and
 * host-added names: they exist on a roster and nowhere else, so `/api/players/[id]` has nothing
 * to answer with and would return `not_found`.
 *
 * **Extracted rather than left as `player.userId !== null` inside the row**, because the reason
 * is not obvious from the expression and because a decision taken inside a component is one no
 * mutation can reach — the shape that produced four defects in two days. The condition is one
 * line; the argument for it is what needed a home.
 */
export function canViewProfile(player: { userId: string | null }): boolean {
  return player.userId !== null;
}

export function matchRowBadge(match: {
  status: MatchStatus;
  viewer: { rsvp: Rsvp | null; attendance: Attendance };
}): RsvpBadge | null {
  if (!isFinished(match.status)) return rsvpBadge(match.viewer.rsvp);
  if (match.viewer.attendance === "unknown") return null;
  return {
    label: ATTENDANCE_LABEL[match.viewer.attendance],
    tone: match.viewer.attendance === "no_show" ? "out" : "in",
    nudge: false,
  };
}

export function rsvpBadge(rsvp: Rsvp | null): RsvpBadge {
  switch (rsvp) {
    case "in":
      return { label: "You're in", tone: "in", nudge: false };
    case "conditional":
      return { label: "In if it locks", tone: "conditional", nudge: false };
    case "waitlist":
      return { label: "Waitlisted", tone: "waitlist", nudge: false };
    case "out":
      return { label: "You're out", tone: "out", nudge: false };
    case null:
      return { label: "You haven't answered", tone: "unanswered", nudge: true };
  }
}

/**
 * Whether the host may take back a player they added.
 *
 * **Mirrors `decideRemovePlayer` and is bound to it by a test in `apps/web`**, which mobile
 * cannot do for itself — the same arrangement as `addPlayerAvailability`, and for the same
 * reason CV-33 and CV-34 exist.
 *
 * **`source` is the whole safety of this control.** Only a `host_added` row may go. A
 * `web_guest` is somebody who asked to come, and declining them is a different act with a
 * different meaning; a squad member removed silently would find out by noticing they were
 * gone. The server refuses both, and offering a control the server refuses is the drift this
 * project keeps closing — so the button simply does not exist on those rows.
 *
 * Closed once the match is over, matching the server: attendance and no-shows are derived
 * from the roster, so removing a row afterwards would rewrite what happened rather than fix
 * a mistake.
 */
export function canRemovePlayer(args: {
  status: MatchStatus;
  isHost: boolean;
  source: string;
}): boolean {
  if (!args.isHost) return false;
  if (!acceptsMatchActions(args.status)) return false;
  return args.source === "host_added";
}

/**
 * Whether this viewer may vouch for this player's attendance — CV-35.
 *
 * **Mirrors `decideVouch` in `apps/web/src/server/match/attendance.ts`**, which mobile cannot
 * import, and is bound to it by an agreement test in `apps/web` rather than transcribed. That
 * binding is the lesson of CV-33 and CV-34, where a screen kept its own copy of a server rule
 * and the two drifted in opposite directions.
 *
 * **Why this control matters more than most.** `adjudicateNoShows` marks people as no-shows
 * automatically at attendance close. Vouching is the *only* correction path, so without a
 * surface the product can damage somebody's show rate — the number the whole assurance model
 * rests on — and offer them no way to contest it.
 *
 * The rules, each answering a different question:
 *
 * - **`completed` only.** Before that there is nothing to correct; `settled` has published
 *   the ratings, so the window has closed.
 * - **Never for yourself.** Vouching for your own attendance is just asserting it again, and
 *   the mark exists precisely because the assertion was doubted.
 * - **The host, or somebody who checked in.** Both were there. A player who did not check in
 *   has no more standing than the record already has.
 * - **Only a `no_show`.** Anything else is already resolved, and the server says so with
 *   `already_resolved` rather than an error — offering the control there would invite a tap
 *   that changes nothing.
 */
export function canVouchForPlayer(args: {
  status: MatchStatus;
  isHost: boolean;
  isSelf: boolean;
  reporterCheckedIn: boolean;
  /**
   * `Attendance`, not a hand-written union of its four values. The canonical type is
   * declared in `../types` — the import this file already had — so copying the values here
   * would put a second definition of the domain vocabulary in the package that owns it, and
   * a value added to `ATTENDANCE` would not reach this signature.
   */
  subjectAttendance: Attendance;
}): boolean {
  if (args.status !== "completed" && args.status !== "live") return false;
  if (args.isSelf) return false;
  if (!args.isHost && !args.reporterCheckedIn) return false;
  return args.subjectAttendance === "no_show" || args.subjectAttendance === "unknown";
}
