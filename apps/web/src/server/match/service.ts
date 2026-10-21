import { canRemoveFromHistory, historyRemovalAvailableAt } from '@campus-ball/shared/history-visibility';
import { visibleInHistory, hiddenHistoryState } from './history-visibility';
import { loadLatenessAudits } from "../rating/lateness";
import { RATING_WINDOW_MS } from '@campus-ball/shared';
import { ratingAdjustment } from "@campus-ball/shared/rating";
import { controlledRosterSquadIds } from "./squad-side";
import { arrivalCommitment, comingLater } from "@campus-ball/shared/arrivals";
import { and, asc, eq, inArray, isNotNull, isNull, ne, or } from "drizzle-orm";
import { squadCrest, projectSquadMatchDetail, squadCreationFitsCapacity, squadAcceptanceFitsCapacity } from "@campus-ball/shared/squad";
import { lineupContext } from "../lineup/context";
import { loadResultCardData } from "./result-card";
import { loadPodiumCardData } from "./podium-card";
import { loadRecapRatings } from "./recap-ratings";
import { loadDayRanking } from './day-ranking';
import { latestClockEvent, manualFullTimeUndoUntil } from "./clock-record";
import { notPlayedState, NOT_PLAYED_UNDO_MS } from "./not-played-state";
import { lineupClosesAt, controllerLineupClosesAt } from "@campus-ball/shared/match-rules";
import { OPEN_MATCH_CAP_MIN } from "@campus-ball/shared/match-rules";
import { refreshProvisionalAutomaticLineup } from "../lineup/service";
import {
  attended,
  newPlayersToRate,
  engineScoreToRatingStars,
  receivedRatingResult,
  showAsRatingCandidateToViewer,
} from "@campus-ball/shared/rating";
import { lineupEligible } from "@campus-ball/shared/arrivals";
import { lineupRosterIsStale } from "@campus-ball/shared/lineup";
import { canVoteForMvp } from "@campus-ball/shared/mvp";
import {
  getDb,
  accounts,
  attendanceReports,
  events,
  matchMvpAwards,
  matchMvpVotes,
  matchPlayers,
  ratings,
  matchRoles,
  matches,
  profiles,
  lineupPreferences,
  squadMembers,
  squads,
  userBlocks,
  users,
  venues,
} from "@campus-ball/db";
import type { Db } from "@campus-ball/db";
import type {
  ClaimRoleInput,
  CreateMatchInput,
  CreateSquadMatchInput,
  AcceptSquadMatchInput,
  DeclineSquadMatchInput,
  ConvertSquadMatchInput,
  MatchDetail,
  MatchResult,
  MatchPlayer,
  MatchRole,
  MatchSummary,
  OfferOrganizerInput,
  OrganizerTrailEntry,
  OffAppOpponentMatch,
  PlayerSummary,
  SquadSearchResult,
  SquadOpponentSuggestion,
  UpdateMatchDetailsInput,
} from "@campus-ball/shared";
import {
  expectedTurnout,
  type MatchOutcome,
} from "@campus-ball/shared/reliability";
import {
  isArrivalEtaMinutes,
  latestSchedulableEnd,
  remindersAreSchedulable,
} from "@campus-ball/shared/reminders";
import { footballDisplayName } from "@campus-ball/shared/player-name";
import { ApiError } from "../errors";
import { acceptableName, acceptableText } from "../moderation/name-filter";
import { createMatchInput } from "@campus-ball/shared/contract";
import { qstashClientFromEnv } from "../qstash/client";
import { excludeDemoMatches } from "../demo-match/config";
import { scheduleMatchReminders } from "../qstash/service";
import { loadHistories, toPlayerSummary } from "../player/service";
import { ratingWindowIsOpen, scheduledRatingRevealAt } from "../rating/service";
import { ratingMembers } from "../rating/participants";
import { searchSquads } from "../squad/membership";
import { loadSquadHeadToHead } from "../squad/results";
import {
  isLockEffect,
  notifyLineupFinalized,
  notifyMatchCreated,
  notifyMatchLocked,
  notifySquadMatchDeclined,
  notifySquadMatchAccepted,
  notifySquadMatchInvited,
} from "../push/match-events";
import { bestEffortApnsSender } from "../push/runtime";
import { attendanceClosesAt } from "./attendance-window";
import { loadMatchForUpdate, recordEvent, type DbLike } from "./repository";
import { isOffAppResultMatch, RESULT_WINDOW_MS } from "./result";
import { canChallengeMatchResult, canReportMatchResult } from "@campus-ball/shared/match-result-authority";
import { loadSquadMatchAuthority } from "./authority";
import { squadReminderAvailability } from "./reach";
import { activeMembershipSquadIds, controlsRosterSide } from "./squad-side";
import { applyStatusTransition } from "./transition";
import { attendanceVouchUndo, canVouchAttendance, hasLocationVerifiedCheckIn } from "./attendance";
import {
  matchOffAppOpponentSuggestions,
  suggestSquadOpponents as loadSquadOpponentSuggestions,
} from "./opponent-suggestions";
import { loadOrganizerFixtureSquads } from "./organizer-fixture";
import { loadVenueHistory, loadVenueHistories } from './venue-history';
import { desc } from 'drizzle-orm';
import { canChangeMatchVenue } from '@campus-ball/shared/match-rules';
import { updateMatchVenueInput, type UpdateMatchVenueInput, type VenueChange } from '@campus-ball/shared';
import { notifyMatchVenueChanged } from '../push/match-events';
import { insertCompetitionFixture, type CompetitionFixtureContext } from "./competition-fixture";
import {
  countsAsConfirmed,
  deriveStatus,
  effectsOfTransition,
  guestsPendingCount,
  matchEndsAt,
  type MatchEffect,
} from "./state";

type PlayerView = {
  matchPlayer: typeof matchPlayers.$inferSelect;
  userName: string | null;
  userImage: string | null;
  profile: typeof profiles.$inferSelect | null;
};

export async function assertVenueAvailableToActor(db: DbLike, venueId: string, userId: string): Promise<void> {
  const [venue] = await db.select({ id: venues.id, squadId: venues.squadId })
    .from(venues)
    .where(and(eq(venues.id, venueId), eq(venues.isActive, true)));
  if (!venue) throw new ApiError("validation_failed", "Venue is not available");
  if (venue.squadId === null) return;
  const [membership] = await db.select({ squadId: squadMembers.squadId })
    .from(squadMembers)
    .where(and(eq(squadMembers.squadId, venue.squadId), eq(squadMembers.userId, userId)));
  if (!membership) throw new ApiError("validation_failed", "Venue is not available");
}

async function assertOrganizerHandoverSquadsAvailable(
  db: DbLike,
  match: Pick<typeof matches.$inferSelect, "squadId" | "awaySquadId">,
): Promise<void> {
  if (match.awaySquadId === null) throw new ApiError("not_found", "Match not found");
  const active = await db.select({ id: squads.id }).from(squads).where(and(
    inArray(squads.id, [match.squadId, match.awaySquadId]),
    isNull(squads.archivedAt),
    isNull(squads.suspendedAt),
  ));
  if (active.length !== 2) throw new ApiError("not_found", "Match not found");
}
const ORGANIZER_TRAIL_EVENT_KINDS = [
  "match.opponent_accepted",
  "match.opponent_declined",
  "match.result_reported",
  "match.result_corrected",
  "match.result_disputed",
  "match.kickoff_changed",
  "match.venue_changed",
] as const;

const organizerTrailKind = (kind: string): OrganizerTrailEntry["kind"] | null => ({
  "match.opponent_accepted": "squad_accepted",
  "match.opponent_declined": "squad_declined",
  "match.result_reported": "result_reported",
  "match.result_corrected": "result_corrected",
  "match.result_disputed": "result_disputed",
  "match.kickoff_changed": "kickoff_changed",
  "match.venue_changed": "venue_changed",
} as Record<string, OrganizerTrailEntry["kind"]>)[kind] ?? null;

async function organizerCandidateAvailable(db: DbLike, userId: string): Promise<boolean> {
  const [candidate] = await db.select({
    userId: accounts.userId,
    suspendedAt: profiles.suspendedAt,
  }).from(accounts)
    .leftJoin(profiles, eq(profiles.userId, accounts.userId))
    .where(eq(accounts.userId, userId));
  return candidate !== undefined && candidate.suspendedAt === null;
}

export function projectMatchResult(
  match: typeof matches.$inferSelect,
  now: Date,
  forfeitSuggestedFor: ("home" | "away")[] = [],
): MatchResult | null {
  if (!isOffAppResultMatch(match) && (match.awaySquadId === null || match.awaySquadAcceptedAt === null ||
      (match.organizerUserId !== null && match.homeSquadAcceptedAt === null) ||
      match.awaySquadDeclinedAt !== null || match.cancelledAt !== null)) return null;
  const endsAt = matchEndsAt(match);
  const reportClosesAt = new Date(endsAt.getTime() + RESULT_WINDOW_MS);
  const status = match.resultRevision === 0
    ? (now >= reportClosesAt ? "closed_unreported" as const : "unreported" as const)
    : match.resultDisputedAt !== null
      ? "disputed" as const
      : match.resultChallengeClosesAt !== null && now >= match.resultChallengeClosesAt
        ? "final" as const
        : "pending" as const;
  return {
    status,
    reportClosesAt: reportClosesAt.toISOString(),
    revision: match.resultRevision,
    outcome: match.resultOutcome,
    forfeitedSide: match.resultForfeitedSide,
    homeScore: match.resultHomeScore,
    awayScore: match.resultAwayScore,
    reportedAt: match.resultReportedAt?.toISOString() ?? null,
    challengeClosesAt: match.resultChallengeClosesAt?.toISOString() ?? null,
    disputeWindowOpen: status === "disputed" && match.resultChallengeClosesAt !== null &&
      now < match.resultChallengeClosesAt,
    disputedBySide: match.resultDisputedBySquadId === null ? null
      : match.resultDisputedBySquadId === match.squadId ? "home" : "away",
    forfeitSuggestedFor,
  };
}

export type MatchService = {
  list(userId: string, supportsTwoSidedResultDisputes?: boolean,
    supportsAppMode?: boolean, supportsSocialPlatform?: boolean): Promise<MatchSummary[]>;
  get(matchId: string, userId: string, sideSquadId?: string,
    supportsTwoSidedResultDisputes?: boolean, supportsSocialPlatform?: boolean): Promise<MatchDetail>;
  /** CB-32: the same match, addressed by the slug a shared link carries. */
  getBySlug(slug: string, userId: string, sideSquadId?: string,
    supportsTwoSidedResultDisputes?: boolean, supportsSocialPlatform?: boolean): Promise<MatchDetail>;
  create(input: CreateMatchInput, userId: string): Promise<MatchDetail>;
  updateDetails(matchId: string, input: UpdateMatchDetailsInput, userId: string): Promise<MatchDetail>;
  updateVenue(matchId: string, input: UpdateMatchVenueInput, userId: string): Promise<MatchDetail>;
  createSquadMatch(input: CreateSquadMatchInput, userId: string,
    competition?: CompetitionFixtureContext): Promise<MatchDetail>;
  searchSquadOpponents(homeSquadId: string, query: string, userId: string): Promise<SquadSearchResult[]>;
  suggestSquadOpponents(homeSquadId: string, userId: string): Promise<SquadOpponentSuggestion[]>;
  matchOffAppOpponentSuggestions(homeSquadId: string, opponentName: string, userId: string): Promise<OffAppOpponentMatch[]>;
  acceptSquadMatch(matchId: string, userId: string, input?: AcceptSquadMatchInput): Promise<MatchDetail>;
  declineSquadMatch(matchId: string, userId: string, input?: DeclineSquadMatchInput): Promise<MatchDetail>;
  convertSquadMatch(matchId: string, input: ConvertSquadMatchInput, userId: string): Promise<MatchDetail>;
  offerOrganizer(matchId: string, input: OfferOrganizerInput, userId: string): Promise<MatchDetail>;
  acceptOrganizerOffer(matchId: string, userId: string): Promise<MatchDetail>;
  stepDownOrganizer(matchId: string, userId: string): Promise<MatchDetail>;
  publish(matchId: string, userId: string): Promise<MatchDetail>;
  claimRole(matchId: string, input: ClaimRoleInput, userId: string): Promise<MatchDetail>;
  releaseRole(matchId: string, input: ClaimRoleInput, userId: string): Promise<MatchDetail>;
};

export type { CompetitionFixtureContext } from "./competition-fixture";

/**
 * Both ends of the window a match can be created in.
 *
 * **The far end was missing and it returned a 500 instead of a message.** Reminders are
 * mandatory, so `create` deletes the match and rethrows when scheduling fails — and QStash
 * refuses to hold a message longer than seven days. `attendance_close` is scheduled at
 * kickoff *plus the duration*, so a kickoff seven days out breaches the limit by the length
 * of the match. The web form defaulted to exactly seven days, which made the default path
 * the failing path, and the host was told "Something went wrong on the match server".
 *
 * Checked against the match's **end** rather than its kickoff, because the end is what
 * breaches: a guard written against kickoff alone would admit a match whose closing job
 * cannot be registered, which is the original bug with a smaller number.
 *
 * A `validation_failed` with a date in it, rather than an unhandled throw — the caller can
 * act on the first and can only stare at the second.
 */
export function assertCreateTiming(kickoffAt: Date, now: Date, durationMin: number): void {
  if (kickoffAt <= now) {
    throw new ApiError("validation_failed", "Kickoff must be in the future");
  }
  const endsAt = new Date(kickoffAt.getTime() + durationMin * 60_000);
  if (!remindersAreSchedulable(endsAt, now)) {
    throw new ApiError(
      "validation_failed",
      `Reminders can only be scheduled up to 7 days ahead, and this match ends after that. Pick a kickoff before ${latestSchedulableEnd(now).toISOString().slice(0, 10)}.`,
    );
  }
}

/**
 * Resolve and lock the squad a new ball belongs to.
 *
 * The one-membership fallback keeps today's create screens working. It is intentionally
 * narrower than "first squad": when a player belongs to two groups, choosing for them can
 * notify and expose the match to the wrong roster. The squad lock also serialises this
 * decision with leaving/archive; either the match is created first and the leave flow must
 * transfer or cancel it, or the membership disappears first and creation is refused.
 */
async function resolveCreateSquad(
  db: DbLike,
  userId: string,
  requestedSquadId: string | undefined,
): Promise<string> {
  let squadId = requestedSquadId;
  if (squadId === undefined) {
    const memberships = await db
      .select({ squadId: squads.id })
      .from(squadMembers)
      .innerJoin(squads, eq(squads.id, squadMembers.squadId))
      .where(and(
        eq(squadMembers.userId, userId),
        isNull(squads.archivedAt),
        isNull(squads.suspendedAt),
      ))
      .orderBy(asc(squadMembers.joinedAt), asc(squads.id))
      .limit(2);
    if (memberships.length === 0) {
      throw new ApiError("not_a_squad_member", "Join a squad before calling a ball");
    }
    if (memberships.length > 1) {
      throw new ApiError("validation_failed", "Choose which squad is calling this ball");
    }
    squadId = memberships[0]?.squadId;
  }

  if (squadId === undefined) {
    throw new ApiError("not_a_squad_member", "Join a squad before calling a ball");
  }

  const [squad] = await db.select({
    id: squads.id,
    archivedAt: squads.archivedAt,
    suspendedAt: squads.suspendedAt,
  })
    .from(squads)
    .where(eq(squads.id, squadId))
    .for("update");
  if (!squad) throw new ApiError("squad_not_found", "Squad not found");
  if (squad.suspendedAt !== null) throw new ApiError("squad_not_found", "Squad not found");
  if (squad.archivedAt !== null) {
    throw new ApiError("squad_archived", "This squad has been archived");
  }

  const [membership] = await db.select({ id: squadMembers.id })
    .from(squadMembers)
    .where(and(eq(squadMembers.squadId, squadId), eq(squadMembers.userId, userId)));
  if (!membership) {
    throw new ApiError("not_a_squad_member", "Join this squad before calling a ball");
  }
  return squad.id;
}

export function assertPublishAllowed(args: {
  isHost: boolean;
  status: string;
  kickoffAt: Date;
  now: Date;
}): "publish" | "already_published" {
  if (!args.isHost) throw new ApiError("not_found", "Match not found");
  if (args.status !== "draft") return "already_published";
  if (args.kickoffAt <= args.now) {
    throw new ApiError("rsvp_closed", "A match cannot be published after kickoff");
  }
  return "publish";
}


function playerSummary(
  view: PlayerView,
  histories: ReadonlyMap<string, MatchOutcome[]>,
  supportsSocialPlatform = true,
): PlayerSummary | null {
  return toPlayerSummary({
    userId: view.matchPlayer.userId,
    userName: view.userName,
    userImage: view.userImage,
    profile: view.profile,
  }, histories, supportsSocialPlatform);
}

/**
 * **CV-165b removed this function's `identityHidden` branch, and the roster mask with it.**
 *
 * The owner asked for one treatment: *"show the player by name with a blocked player badge."* A
 * roster that replaced the name with "Blocked player" while every list showed it was two
 * treatments for one state, and the masked version was the one that hid a person so thoroughly
 * that a block could not be undone.
 *
 * **Removing it for everybody, rather than only for the viewer's own blocks, is the safety
 * choice and not the lazy one.** After CV-165 the two directions are distinguishable: your own
 * blocks are visible to you, and people who blocked you are hidden from your *lists* but still
 * sit on a shared match's roster, because a roster is who actually played. Had the mask stayed
 * for that second group, every remaining "Blocked player" row would necessarily have been
 * somebody who blocked the viewer — **turning the mask into the exact disclosure this product has
 * never made.** A name in a roster you are also on discloses nothing: you were both there.
 *
 * The badge lives on the client, from `listUserBlocks`, so nothing here needs to know about blocks.
 */
function toMatchPlayer(
  view: PlayerView,
  summary: PlayerSummary | null,
): MatchPlayer {
  const row = view.matchPlayer;
  return {
    id: row.id,
    squadId: row.squadId,
    userId: row.userId,
    displayName: summary
      ? footballDisplayName(summary)
      : row.userId
      ? "Unavailable player"
      : row.guestName ?? (row.guestJerseyNo === null ? "Guest" : `#${row.guestJerseyNo}`),
    avatarUrl: summary?.avatarUrl ?? null,
    rsvp: row.rsvp,
    rsvpAt: row.rsvpAt.toISOString(),
    firstCommittedAt: row.firstCommittedAt?.toISOString() ?? null,
    arrangedArrivalAt: row.arrangedArrivalAt?.toISOString() ?? null,
    addedAfterFullTimeAt: row.addedAfterFullTimeAt?.toISOString() ?? null,
    arrivalExcused: row.addedAfterFullTimeAt != null,
    source: row.source,
    isVerified: row.isVerified,
    checkedInAt: row.checkedInAt?.toISOString() ?? null,
    /**
     * #273. Projected for every player, not only the viewer: the squad standing at the pitch is
     * the audience for "On my way · 10 min", and a viewer-only field would leave them looking at
     * a roster that still says nothing while their phone has the answer.
     */
    onMyWayAt: row.onMyWayAt?.toISOString() ?? null,
    onMyWayEtaMin: isArrivalEtaMinutes(row.onMyWayEtaMin) ? row.onMyWayEtaMin : null,
    attendance: row.attendance,
    team: row.team,
    lineupSlot: row.lineupPosition && row.lineupOrdinal
      ? { position: row.lineupPosition, ordinal: row.lineupOrdinal }
      : null,
    badge: summary?.badge ?? "new",
    rating: summary?.rating ?? null,
    jerseyNo: summary?.jerseyNo ?? row.guestJerseyNo ?? null,
    preferredPositions: summary?.positions ?? (row.guestPreferredPosition ? [row.guestPreferredPosition] : []),
  };
}

function toRole(
  row: typeof matchRoles.$inferSelect,
  claimantName: string | null,
): MatchRole {
  return {
    kind: row.kind,
    isRequired: row.isRequired,
    claimedBy: row.claimedBy
      ? { id: row.claimedBy, displayName: claimantName ?? "Player" }
      : null,
  };
}

/**
 * Which matches this viewer may see at all — CB-35.
 *
 * **`list()` filtered on `ne(status, "draft")` and nothing else**, so every signed-in caller
 * saw every published match in the system and could read each one's full roster — names,
 * avatars, RSVP states, attendance, check-in, badges. CB-28 established the opposite
 * principle for squads days earlier: `searchSquads` withholds rosters from non-members,
 * because a member of one squad is a stranger to every other. `matches.squad_id` appeared in
 * this file only as a join for the `squad` field and twice inside `create` — never as a
 * filter.
 *
 * ## The rule, and why it is three clauses rather than one
 *
 * **Squad membership alone is not enough, and getting that wrong is worse than the gap.** A
 * member of squad A who joined a squad B match before this landed still holds a
 * `matchPlayers` row in it. Scoping by membership alone would make a match they are *playing
 * in* vanish from their own screen with no route back — which is CV-39, a live defect this
 * board already paid for, reintroduced by a privacy fix.
 *
 * So: a match in one of my squads, **or** a match I am on the roster of, **or** one I host.
 * The third is belt-and-braces — a host always has a roster row today — but it is one
 * comparison, and a host who cannot see their own match is the worst failure of the three.
 *
 * ## Scope, stated rather than assumed
 *
 * Used by `list`, `get` and `getBySlug` together, because closing enumeration while leaving
 * direct reads open would fix the row's headline and not the exposure underneath it. The
 * contract's own `matchBySlug` docblock already states the invariant this implements: *a
 * non-member cannot enumerate or read a squad's matches.*
 *
 * **Refused as `not_found`, never `403`.** `searchSquads` answers a non-member with a 403
 * deliberately — squads are globally searchable, so their existence is not a secret. A match
 * is the opposite: a 403 would confirm both that the id exists and which squad it belongs
 * to. Same refusal, two codes, because the two leak differently.
 *
 * **This is a product-visible boundary and it is the owner's to overturn.** Today production
 * has one squad, so nothing changes for anybody; the day there are two, a link shared across
 * squads stops resolving in-app until the recipient joins. The squads brief makes joining
 * immediate and search global, so that path exists — but it is a decision, not a mechanic.
 */
function visibleToViewer(db: Db, userId: string) {
  const mySquadIds = db
    .select({ squadId: squadMembers.squadId })
    .from(squadMembers)
    .where(eq(squadMembers.userId, userId));
  const myRosterMatchIds = db
    .select({ matchId: matchPlayers.matchId })
    .from(matchPlayers)
    .where(eq(matchPlayers.userId, userId));
  const myControlledSquadIds = db
    .select({ squadId: squadMembers.squadId })
    .from(squadMembers)
    .innerJoin(squads, eq(squads.id, squadMembers.squadId))
    .where(and(
      eq(squadMembers.userId, userId),
      inArray(squadMembers.role, ["owner", "manager"]),
      isNull(squads.archivedAt),
      isNull(squads.suspendedAt),
    ));

  return or(
    inArray(matches.squadId, mySquadIds),
    and(
      isNotNull(matches.awaySquadAcceptedAt),
      inArray(matches.awaySquadId, mySquadIds),
    ),
    inArray(matches.awaySquadId, myControlledSquadIds),
    inArray(matches.id, myRosterMatchIds),
    eq(matches.hostId, userId),
    eq(matches.organizerUserId, userId),
    eq(matches.organizerOfferUserId, userId),
  );
}

async function loadDetail(
  db: Db,
  matchId: string,
  userId: string,
  options: { now?: Date; allowUnavailableAwaySquad?: boolean; sideSquadId?: string;
    supportsTwoSidedResultDisputes?: boolean; supportsSocialPlatform?: boolean;
    /**
     * **#279 fix 2. Skips the two share-card version stamps, and with them ~16 queries.**
     *
     * `resultCardVersion` is `sha256` of the fully assembled card, so producing it means building
     * the whole card — `loadResultCardData` is ~9 queries, `loadPodiumCardData` ~7 — and then
     * throwing the card away and keeping the hash. `loadDetail` never returns the card itself.
     *
     * That is defensible for one match. It was being paid **for every match in the list**, and
     * then again for every match the client re-fetched, because `list` builds each summary by
     * calling `loadDetail`. The measured cost was the largest single item on Home.
     *
     * **The hash cannot be made cheap without making it wrong.** It is used as an `immutable`
     * one-year cache key for the OG image (`resultCardCacheHeaders`), so a stamp that missed any
     * input would serve a stale card for a year. The fix is therefore not a cheaper hash but
     * fewer of them: skip the stamp where nothing reads it.
     */
    skipCardVersions?: boolean; venueHistory?: VenueChange[] } = {},
): Promise<MatchDetail> {
  const now = options.now ?? new Date();
  const [base] = await db
    // `innerJoin` on squads rather than `leftJoin`: `matches.squad_id` is non-null and
    // foreign-keyed since migration 0001, so a match with no squad row cannot exist. A left
    // join would compile, hand back a null name, and force a fallback that quietly invents
    // a label for a state the database forbids.
    .select({ match: matches, venue: venues, squad: squads })
    .from(matches)
    .innerJoin(venues, eq(venues.id, matches.venueId))
    .innerJoin(squads, eq(squads.id, matches.squadId))
    .where(eq(matches.id, matchId));
  if (!base) throw new ApiError("not_found", "Match not found");
  if (base.squad.suspendedAt !== null) throw new ApiError("not_found", "Match not found");
  // CB-35. Asked as a second query rather than folded into the select above, so the refusal
  // is one branch that every caller of `loadDetail` passes through — `get`, `getBySlug` and
  // each row `list` expands. A `where` on the join would have to be repeated at all three.
  const [visible] = await db
    .select({ id: matches.id })
    .from(matches)
    .where(and(eq(matches.id, matchId), visibleToViewer(db, userId)));
  if (!visible) throw new ApiError("not_found", "Match not found");
  const [organizer] = base.match.organizerUserId === null
    ? []
    : await db.select({
        userName: users.name,
        profileName: profiles.displayName,
        nickname: profiles.nickname,
      })
        .from(users)
        .leftJoin(profiles, eq(profiles.userId, users.id))
        .where(eq(users.id, base.match.organizerUserId));
  const organizerName = organizer
    ? footballDisplayName({
        displayName: organizer.profileName ?? organizer.userName,
        nickname: organizer.nickname,
      })
    : null;
  const authority = await loadSquadMatchAuthority(db, base.match, userId, now);
  const pendingOrganizerOfferAvailable = base.match.organizerOfferUserId === null
    ? false
    : await organizerCandidateAvailable(db, base.match.organizerOfferUserId);
  if (base.match.status === "draft" &&
    !(base.match.organizerUserId !== null &&
      (authority.isOrganizer || authority.controlsHome || authority.controlsAway)) &&
    base.match.hostId !== userId && base.match.organizerOfferUserId !== userId) {
    throw new ApiError("not_found", "Match not found");
  }
  const opponentStatus = base.match.awaySquadId === null
    ? null
    : base.match.awaySquadAcceptedAt !== null
      ? "accepted" as const
      : base.match.awaySquadDeclinedAt !== null
        ? "declined" as const
        : "pending" as const;
  const homeStatus = base.match.organizerUserId === null
    ? null
    : base.match.homeSquadAcceptedAt !== null
      ? "accepted" as const
      : base.match.homeSquadDeclinedAt !== null
        ? "declined" as const
        : "pending" as const;
  const resultSidesAccepted = base.match.awaySquadAcceptedAt !== null &&
    (base.match.organizerUserId === null || base.match.homeSquadAcceptedAt !== null);
  const [awaySquad] = base.match.awaySquadId === null
    ? []
    : await db.select().from(squads).where(eq(squads.id, base.match.awaySquadId));
  const trailAwaySquadId = base.match.awaySquadId;
  const organizerTrail = !authority.isOrganizer || trailAwaySquadId === null
    ? null
    : await (async (): Promise<OrganizerTrailEntry[]> => {
        const controllerRows = await db.select({
          squadId: squadMembers.squadId,
          userId: squadMembers.userId,
          role: squadMembers.role,
          joinedAt: squadMembers.joinedAt,
          userName: users.name,
          profileName: profiles.displayName,
          nickname: profiles.nickname,
          suspendedAt: profiles.suspendedAt,
        })
          .from(squadMembers)
          .innerJoin(users, eq(users.id, squadMembers.userId))
          .leftJoin(profiles, eq(profiles.userId, squadMembers.userId))
          .where(and(
            inArray(squadMembers.squadId, [base.match.squadId, trailAwaySquadId]),
            inArray(squadMembers.role, ["owner", "manager"]),
          ))
          .orderBy(asc(squadMembers.joinedAt), asc(squadMembers.userId));
        const contactFor = (squadId: string) => {
          const eligible = controllerRows.filter((row) =>
            row.squadId === squadId && row.suspendedAt === null);
          const contact = eligible.find((row) => row.role === "owner")
            ?? eligible.find((row) => row.role === "manager");
          return contact
            ? {
                userId: contact.userId,
                displayName: footballDisplayName({
                  displayName: contact.profileName ?? contact.userName,
                  nickname: contact.nickname,
                }),
              }
            : null;
        };
        const homeContact = contactFor(base.match.squadId);
        const awayContact = contactFor(trailAwaySquadId);
        const eventRows = await db.select({
          id: events.id,
          kind: events.kind,
          userId: events.userId,
          payload: events.payload,
          createdAt: events.createdAt,
        }).from(events).where(and(
          eq(events.matchId, matchId),
          inArray(events.kind, [...ORGANIZER_TRAIL_EVENT_KINDS]),
        )).orderBy(asc(events.createdAt), asc(events.id));
        return eventRows.flatMap((event): OrganizerTrailEntry[] => {
          const kind = organizerTrailKind(event.kind);
          if (kind === null) return [];
          const payload = event.payload !== null && typeof event.payload === "object"
            ? event.payload as Record<string, unknown>
            : {};
          const payloadSquadId = typeof payload.squadId === "string" ? payload.squadId : null;
          const representedSide = payload.representedSide === "home" || payload.representedSide === "away"
            ? payload.representedSide
            : null;
          const squadId = payloadSquadId ?? (representedSide === "home"
            ? base.match.squadId
            : representedSide === "away" ? trailAwaySquadId : null);
          const contact = squadId === base.match.squadId
            ? homeContact
            : squadId === trailAwaySquadId ? awayContact : null;
          return [{
            kind,
            occurredAt: event.createdAt.toISOString(),
            actorName: event.userId === base.match.organizerUserId
              ? organizerName
              : contact?.userId === event.userId ? contact.displayName : null,
            squadName: squadId === base.match.squadId
              ? base.squad.name
              : squadId === trailAwaySquadId ? awaySquad?.name ?? "Away squad" : null,
          }];
        });
      })();
  const challengeAuthority = base.match.organizerUserId !== null &&
      options.supportsTwoSidedResultDisputes === false
    ? { controlsHome: false, controlsAway: authority.controlsAway }
    : authority;
  const controlsDisputeOwner = base.match.resultDisputedBySquadId === base.match.squadId
    ? challengeAuthority.controlsHome
    : base.match.resultDisputedBySquadId === base.match.awaySquadId
      ? challengeAuthority.controlsAway
      : false;
  const awaySquadUnavailable = base.match.awaySquadId !== null &&
    (!awaySquad || awaySquad.suspendedAt !== null);
  const unconfirmedHomeGame = base.match.awaySquadAcceptedAt === null && now >= base.match.kickoffAt;
  if (awaySquadUnavailable && !options.allowUnavailableAwaySquad && !unconfirmedHomeGame) {
    throw new ApiError("not_found", "Match not found");
  }

  /**
   * CV-85. Only this viewer's rows: ratings are double-blind until the reveal, so a query that
   * fetched everybody's would be a leak waiting for a careless render.
   */
  const viewerRatings = await db
    .select({ rateeId: ratings.rateeId, overall: ratings.overall, createdAt: ratings.createdAt })
    .from(ratings)
    .where(and(eq(ratings.matchId, matchId), eq(ratings.raterId, userId), ne(ratings.raterId, ratings.rateeId)));
  const [viewerMvpVote] = await db
    .select({ candidatePlayerId: matchMvpVotes.candidateMatchPlayerId })
    .from(matchMvpVotes)
    .innerJoin(matchPlayers, eq(matchPlayers.id, matchMvpVotes.candidateMatchPlayerId))
    .where(and(eq(matchMvpVotes.matchId, matchId), eq(matchMvpVotes.voterId, userId),
      or(isNull(matchPlayers.userId), ne(matchPlayers.userId, userId))));

  const rawPlayerRows = await db
    .select({ matchPlayer: matchPlayers, userName: users.name, userImage: users.image, profile: profiles })
    .from(matchPlayers)
    .leftJoin(users, eq(users.id, matchPlayers.userId))
    .leftJoin(profiles, eq(profiles.userId, matchPlayers.userId))
    .where(eq(matchPlayers.matchId, matchId))
    .orderBy(asc(matchPlayers.rsvpAt));
  const organizerControllerRows = authority.isOrganizer && base.match.awaySquadId !== null
    ? await db.select({
        squadId: squadMembers.squadId,
        userId: squadMembers.userId,
        role: squadMembers.role,
        joinedAt: squadMembers.joinedAt,
        userName: users.name,
        profileName: profiles.displayName,
        nickname: profiles.nickname,
        profileSuspendedAt: profiles.suspendedAt,
      })
        .from(squadMembers)
        .innerJoin(users, eq(users.id, squadMembers.userId))
        .leftJoin(profiles, eq(profiles.userId, squadMembers.userId))
        .where(and(
          inArray(squadMembers.squadId, [base.match.squadId, base.match.awaySquadId]),
          inArray(squadMembers.role, ["owner", "manager"]),
        ))
        .orderBy(asc(squadMembers.joinedAt), asc(squadMembers.userId))
    : [];
  const organizerContactFor = (squadId: string) => {
    const eligible = organizerControllerRows.filter((row) =>
      row.squadId === squadId && row.profileSuspendedAt === null);
    const contact = eligible.find((row) => row.role === "owner")
      ?? eligible.find((row) => row.role === "manager");
    return contact
      ? {
          displayName: footballDisplayName({
            displayName: contact.profileName ?? contact.userName,
            nickname: contact.nickname,
          }),
        }
      : null;
  };
  const organizerSquadContacts = authority.isOrganizer && base.match.awaySquadId !== null
    ? {
        home: organizerContactFor(base.match.squadId),
        away: organizerContactFor(base.match.awaySquadId),
      }
    : null;
  const organizerCheckInCounts = authority.isOrganizer && base.match.awaySquadId !== null
    ? {
        home: rawPlayerRows.filter((row) =>
          (row.matchPlayer.squadId ?? base.match.squadId) === base.match.squadId &&
          row.matchPlayer.checkedInAt !== null).length,
        away: rawPlayerRows.filter((row) =>
          row.matchPlayer.squadId === base.match.awaySquadId &&
          row.matchPlayer.checkedInAt !== null).length,
      }
    : null;
  const playerRows = rawPlayerRows.filter((row) => {
    if (row.matchPlayer.source !== "web_guest" || row.matchPlayer.isVerified) return true;
    const rosterSquadId = base.match.awaySquadId === null
      ? null
      : row.matchPlayer.squadId ?? base.match.squadId;
    return controlsRosterSide(base.match, authority, rosterSquadId);
  });

  const userIds = playerRows.flatMap((row) => row.matchPlayer.userId ? [row.matchPlayer.userId] : []);
  const histories = await loadHistories(db, userIds, now);
  const summaries = new Map<string, PlayerSummary>();
  for (const view of playerRows) {
    const summary = playerSummary(view, histories, options.supportsSocialPlatform);
    if (summary) summaries.set(summary.id, summary);
  }
  /**
   * **CV-165b: the block read that used to sit here is gone.** It fetched every block touching the
   * viewer purely to decide whom to rename, and nothing else on this path consulted it. With the
   * mask removed the roster is simply who played, and the viewer's own blocks are marked on the
   * client from `listUserBlocks` — one source for the badge everywhere, rather than a roster that
   * learns about blocks by a different route than every list does.
   */
  const players = playerRows.map((view) =>
    toMatchPlayer(
      view,
      view.matchPlayer.userId ? summaries.get(view.matchPlayer.userId) ?? null : null,
    ),
  );

  const roleRows = await db
    .select({
      role: matchRoles,
      userName: users.name,
      profileName: profiles.displayName,
      nickname: profiles.nickname,
      suspendedAt: profiles.suspendedAt,
    })
    .from(matchRoles)
    .leftJoin(users, eq(users.id, matchRoles.claimedBy))
    .leftJoin(profiles, eq(profiles.userId, matchRoles.claimedBy))
    .where(eq(matchRoles.matchId, matchId));
  const roles = roleRows.map((row) => toRole(
    row.role,
    row.suspendedAt
      ? "Unavailable player"
      : footballDisplayName({
          displayName: row.profileName ?? row.userName ?? "Player",
          nickname: row.nickname,
        }),
  ));

  const facts = {
    publishedAt: base.match.status === "draft" ? null : base.match.createdAt,
    cancelledAt: base.match.cancelledAt,
    lockedAt: base.match.lockedAt,
    kickoffAt: base.match.kickoffAt,
    durationMin: base.match.durationMin,
    endedAt: base.match.endedAt,
    minPlayers: base.match.minPlayers,
    maxPlayers: base.match.maxPlayers,
    ratingsRevealedAt: base.match.ratingsRevealedAt,
    homeSquadId: base.match.squadId,
    awaySquadId: base.match.awaySquadId,
    awaySquadAcceptedAt: base.match.awaySquadAcceptedAt,
    homeMinPlayers: base.match.homeMinPlayers,
    awayMinPlayers: base.match.awayMinPlayers,
  };
  const status = deriveStatus(facts, players, roles.map((role) => ({
    kind: role.kind,
    isRequired: role.isRequired,
    claimedBy: role.claimedBy?.id ?? null,
  })), now);
  const confirmedPlayers = players.filter(countsAsConfirmed);
  const eligibleLineupIds = players.filter(lineupEligible).map((player) => player.id);
  const assignedLineupIds = players
    .filter((player) => player.team !== null && player.lineupSlot !== null)
    .map((player) => player.id);
  const hasHistoricalRate = confirmedPlayers.some((player) => {
    if (!player.userId) return false;
    const rate = summaries.get(player.userId)?.showRate;
    return rate !== null && rate !== undefined;
  });
  const rates = hasHistoricalRate
    ? confirmedPlayers.map((player) => {
        if (!player.userId) return 0.8;
        return summaries.get(player.userId)?.showRate ?? 0.8;
      })
    : [];
  const viewerPlayer = players.find((player) => player.userId === userId);
  const [attendanceVouchRows, hasVerifiedCheckIn, attendanceUndoRows] = await Promise.all([
    db.select({
      subjectId: attendanceReports.subjectId,
      reporterId: attendanceReports.reporterId,
      reporterName: users.name,
      reporterProfileName: profiles.displayName,
      reporterNickname: profiles.nickname,
      reporterSuspendedAt: profiles.suspendedAt,
      createdAt: attendanceReports.createdAt,
    }).from(attendanceReports)
      .leftJoin(users, eq(users.id, attendanceReports.reporterId))
      .leftJoin(profiles, eq(profiles.userId, attendanceReports.reporterId))
      .where(and(
        eq(attendanceReports.matchId, matchId),
        eq(attendanceReports.kind, "vouch"),
      )).orderBy(asc(attendanceReports.createdAt)),
    hasLocationVerifiedCheckIn(db, matchId),
    db.select({ payload: events.payload }).from(events).where(and(
      eq(events.matchId, matchId),
      eq(events.kind, "attendance.vouch_undone"),
    )),
  ]);
  const latestVouchBySubject = new Map(attendanceVouchRows.map((row) => [row.subjectId, row]));
  const guestVouchHistory = players.some(player => player.userId === null) ? await db.select().from(events).where(and(
    eq(events.matchId, matchId), inArray(events.kind, ['attendance.vouched', 'attendance.vouch_undone'])))
    .orderBy(desc(events.createdAt), desc(events.id)) : [];

  const hostFinalizedAttendanceIds = new Set(attendanceUndoRows.flatMap((event) => {
    const undo = attendanceVouchUndo(event.payload);
    return undo?.byHost ? [undo.playerId] : [];
  }));
  const checkinOpens = new Date(base.match.kickoffAt.getTime() - 30 * 60_000);
  const checkinCloses = lineupClosesAt(base.match.kickoffAt, base.match.durationMin, base.match.endedAt);
  const canCheckInStatus = !["draft", "settled", "cancelled"].includes(status);
  const ratingMember = status === "completed" && base.match.ratingsRevealAt !== null &&
    now < base.match.ratingsRevealAt
    ? (await ratingMembers(db, matchId)).find(member => member.userId === userId) : undefined;
  const viewerRatingWindowOpen = ratingWindowIsOpen({
    status,
    ratingsRevealAt: base.match.ratingsRevealAt ? new Date(base.match.ratingsRevealAt) : null,
    checkedInAt: viewerPlayer?.checkedInAt ? new Date(viewerPlayer.checkedInAt) : null,
    attendance: viewerPlayer?.attendance ?? "unknown",
    activeSquadMember: ratingMember?.activeSquadMember === true,
    now,
  });
  // The append-only submission event advances on edits too; rating.createdAt does not.
  // Never read another viewer's submissions or expose the timestamps to the client.
  const viewerSubmissionEvents = !viewerRatingWindowOpen || viewerRatings.length === 0 ? [] : await db.select({ createdAt: events.createdAt }).from(events)
    .where(and(eq(events.matchId, matchId), eq(events.userId, userId), eq(events.kind, 'rating.submitted')));
  const lastRatingAt = viewerRatings.length === 0 ? null : Math.max(...(
    viewerSubmissionEvents.length > 0 ? viewerSubmissionEvents : viewerRatings
  ).map(row => row.createdAt.getTime()));
  const rosterUserIds = viewerRatingWindowOpen
    ? [...new Set(players.flatMap((player) => player.userId ? [player.userId] : []))]
    : [];
  const receivedWhileOpen = viewerRatingWindowOpen
    ? await db.select({ raterId: ratings.raterId }).from(ratings).where(and(
        eq(ratings.matchId, matchId), eq(ratings.rateeId, userId), ne(ratings.raterId, ratings.rateeId),
      ))
    : [];
  const activeAccounts = rosterUserIds.length === 0
    ? []
    : await db.select({ userId: accounts.userId }).from(accounts)
        .where(inArray(accounts.userId, rosterUserIds));
  const activeAccountIds = new Set(activeAccounts.map((account) => account.userId));
  const profileBackedUserIds = new Set(playerRows.flatMap((view) =>
    view.matchPlayer.userId && view.profile?.suspendedAt === null ? [view.matchPlayer.userId] : []));
  const otherUserIds = rosterUserIds.filter((candidateId) => candidateId !== userId);
  const blockRows = otherUserIds.length === 0
    ? []
    : await db.select({ blockerId: userBlocks.blockerId, blockedUserId: userBlocks.blockedUserId })
        .from(userBlocks)
        .where(or(
          and(eq(userBlocks.blockerId, userId), inArray(userBlocks.blockedUserId, otherUserIds)),
          and(inArray(userBlocks.blockerId, otherUserIds), eq(userBlocks.blockedUserId, userId)),
        ));
  const blockedCandidateIds = new Set(blockRows.map((block) =>
    block.blockerId === userId ? block.blockedUserId : block.blockerId));
  const outgoingBlockedCandidateIds = new Set(blockRows.flatMap((block) =>
    block.blockerId === userId ? [block.blockedUserId] : []));
  const playerViewById = new Map(playerRows.map((view) => [view.matchPlayer.id, view]));
  const ratingViewer = ratingMember ?? null;
  const projectedPlayers = players.map((player) => {
    const activeCandidate = player.userId &&
      activeAccountIds.has(player.userId) &&
      profileBackedUserIds.has(player.userId)
      ? player
      : { ...player, userId: null };
    const preference = playerViewById.get(player.id)?.profile?.allowCrossSquadRatings ?? false;
    const guestEvent = player.userId === null ? guestVouchHistory.find(event => (event.payload as { playerId?: string } | null)?.playerId === player.id) : undefined;
    const guestReporter = guestEvent?.kind === 'attendance.vouched' ? (guestEvent.payload as { reporterId?: string } | null)?.reporterId : undefined;
    const guestVoucher = guestReporter ? players.find(row => row.userId === guestReporter) : undefined;
    const vouch = player.userId ? latestVouchBySubject.get(player.userId) : guestReporter && guestEvent ? {
      reporterId: guestReporter, createdAt: guestEvent.createdAt, reporterSuspendedAt: null,
      reporterName: guestVoucher?.displayName ?? 'Squad controller', reporterProfileName: null, reporterNickname: null,
    } : undefined;
    const activeVouch = player.attendance === "present" || player.attendance === "late" ? vouch : undefined;
    return {
      ...player,
      commitment: arrivalCommitment(player, base.match.kickoffAt),
      canVouchAttendance: (base.match.hostId === userId || !hostFinalizedAttendanceIds.has(player.id)) && canVouchAttendance({
        status,
        isHost: authority.canManageRoster && (base.match.awaySquadId === null || controlledRosterSquadIds(base.match, authority).includes(player.squadId ?? base.match.squadId)),
        isSelf: player.userId !== null && player.userId === userId,
        isTeammate: (authority.canManageRoster && (base.match.awaySquadId === null || controlledRosterSquadIds(base.match, authority).includes(player.squadId ?? base.match.squadId))) || (player.squadId ?? base.match.squadId) ===
          (viewerPlayer?.squadId ?? base.match.squadId),
        reporterAttended: viewerPlayer !== undefined && viewerPlayer.checkedInAt !== null,
        hasVerifiedCheckIn,
        subjectAttendance: player.attendance,
        subjectConfirmed: (player.rsvp === "in" || player.rsvp === "conditional") && player.isVerified,
      }),
      canCorrectVouchAttendance: (status === 'live' || status === 'completed') && activeVouch !== undefined && authority.canManageRoster
        && (base.match.awaySquadId === null || controlledRosterSquadIds(base.match, authority).includes(player.squadId ?? base.match.squadId)),
      canUndoAttendanceVouch: status === "completed" && player.userId !== null && activeVouch !== undefined &&
        (base.match.hostId === userId || activeVouch.reporterId === userId),
      attendanceVouchedBy: activeVouch ? {
        userId: activeVouch.reporterId,
        at: activeVouch.createdAt.toISOString(),
        displayName: activeVouch.reporterSuspendedAt !== null
          ? "Unavailable player"
          : footballDisplayName({
              displayName: activeVouch.reporterProfileName ?? activeVouch.reporterName ?? "Player",
              nickname: activeVouch.reporterNickname,
            }),
      } : null,
      showAsRatingCandidateToViewer: showAsRatingCandidateToViewer(
        ratingViewer,
        activeCandidate,
        {
          windowOpen: viewerRatingWindowOpen,
          blocked: player.userId ? blockedCandidateIds.has(player.userId) : false,
          homeSquadId: base.match.squadId,
          awaySquadId: base.match.awaySquadId,
          rateeAllowsCrossSquadRatings: preference,
        },
      ),
      showAsMvpCandidateToViewer: canVoteForMvp(
        viewerPlayer,
        player.userId && !summaries.has(player.userId) ? null : player,
        {
          windowOpen: viewerRatingWindowOpen,
          // The viewer already knows whom they blocked, so omit that dead control. Keep an
          // incoming block private: the authoritative symmetric check remains on the write.
          blocked: player.userId ? outgoingBlockedCandidateIds.has(player.userId) : false,
          homeSquadId: base.match.squadId,
          awaySquadId: base.match.awaySquadAcceptedAt && !base.match.awaySquadDeclinedAt
            ? base.match.awaySquadId
            : null,
        },
      ),
    };
  });
  const ratingResultEligible =
    viewerPlayer !== undefined &&
    attended(viewerPlayer) &&
    base.match.ratingsRevealAt !== null &&
    (status === "completed" || status === "settled");
  const receivedRows = ratingResultEligible && base.match.ratingsRevealedAt !== null
    ? await db.select({
        overall: ratings.overall,
        profileName: profiles.displayName,
        nickname: profiles.nickname,
        userName: users.name,
      }).from(ratings)
        .leftJoin(profiles, eq(profiles.userId, ratings.raterId))
        .leftJoin(users, eq(users.id, ratings.raterId))
        .where(and(eq(ratings.matchId, matchId), eq(ratings.rateeId, userId), ne(ratings.raterId, ratings.rateeId)))
    : [];
  const ownArrivalAudit = base.match.ratingsRevealedAt && base.match.ratingsRevealedAt <= now
    ? (await loadLatenessAudits(db, matchId)).get(userId) : undefined;
  const ratingReceived = receivedRatingResult({
    ...(ownArrivalAudit ? { adjustment: ratingAdjustment(ownArrivalAudit) } : {}),
    eligible: ratingResultEligible,
    revealed: base.match.ratingsRevealedAt !== null,
    ratings: receivedRows.map((rating) => ({
      raterName: footballDisplayName({
        displayName: rating.profileName ?? rating.userName ?? "Player",
        nickname: rating.nickname,
      }),
      stars: engineScoreToRatingStars(rating.overall),
    })),
  });
  const lineupEvents = base.match.lineupGeneratedAt === null
    ? []
    : await db.select({ kind: events.kind, payload: events.payload, createdAt: events.createdAt,
        actorName: users.name, displayName: profiles.displayName, nickname: profiles.nickname, suspendedAt: profiles.suspendedAt })
        .from(events)
        .leftJoin(users, eq(users.id, events.userId))
        .leftJoin(profiles, eq(profiles.userId, events.userId))
        .where(and(
          eq(events.matchId, matchId),
          inArray(events.kind, ["lineup.generated", "lineup.updated"]),
        ));
  const currentLineupEvent = lineupEvents.find((event) =>
    (event.payload as { revision?: unknown } | null)?.revision === base.match.lineupRevision);
  const afterFullTimeEdit = lineupEvents.filter(event =>
    (event.payload as { afterFullTime?: unknown } | null)?.afterFullTime === true)
    .sort((a, b) => Number((b.payload as { revision: number }).revision) - Number((a.payload as { revision: number }).revision))[0];

  const context = await lineupContext(db, base.match, userId, "read", options.sideSquadId, now);
  const reminderAvailability = await squadReminderAvailability(db, {
    matchId,
    userId,
    preferredSquadId: context.viewerSquadId,
    now,
  });
  const participantSquadIds = base.match.awaySquadAcceptedAt === null
    ? []
    : await activeMembershipSquadIds(db, userId, base.match);
  const [account] = base.match.homeMinPlayers === null ? [] : await db.select({
    mode: profiles.lineupViewMode, revision: profiles.lineupViewRevision,
  }).from(profiles).where(eq(profiles.userId, userId));
  const [override] = base.match.homeMinPlayers === null || context.viewerSquadId === null ? []
    : await db.select({ mode: lineupPreferences.mode }).from(lineupPreferences).where(and(
      eq(lineupPreferences.userId, userId), eq(lineupPreferences.matchId, matchId),
      eq(lineupPreferences.squadId, context.viewerSquadId),
    ));
  const forfeitSuggestedFor: ("home" | "away")[] = [];
  if (now >= base.match.kickoffAt && base.match.resultRevision === 0) {
    const homeCheckedIn = players.filter(player =>
      player.squadId === base.match.squadId && player.checkedInAt !== null).length;
    const awayCheckedIn = players.filter(player =>
      player.squadId === base.match.awaySquadId && player.checkedInAt !== null).length;
    if (base.match.homeMinPlayers !== null && homeCheckedIn < base.match.homeMinPlayers) {
      forfeitSuggestedFor.push("home");
    }
    if (base.match.awayMinPlayers !== null && awayCheckedIn < base.match.awayMinPlayers) {
      forfeitSuggestedFor.push("away");
    }
  }
  const canonicalResult = projectMatchResult(base.match, now, forfeitSuggestedFor);
  const maySeeContestedResult = authority.isOrganizer || authority.controlsHome || authority.controlsAway ||
    participantSquadIds.includes(base.match.squadId) ||
    (base.match.awaySquadId !== null && participantSquadIds.includes(base.match.awaySquadId));
  const result = canonicalResult?.status === "final" || maySeeContestedResult ? canonicalResult : null;
  const activeResultSides =
    base.squad.archivedAt === null && base.squad.suspendedAt === null &&
    awaySquad !== undefined && awaySquad.archivedAt === null && awaySquad.suspendedAt === null;
  const reportWindowOpen = result !== null && now < new Date(result.reportClosesAt);
  // An off-app match reports against the home squad alone (owner, 2026-10-14).
  const offAppResult = isOffAppResultMatch(base.match);
  const resultSidesReady = offAppResult
    ? base.squad.archivedAt === null && base.squad.suspendedAt === null
    : resultSidesAccepted && activeResultSides;
  const challengeWindowOpen = result?.challengeClosesAt !== null && result?.challengeClosesAt !== undefined &&
    now < new Date(result.challengeClosesAt);
  const homeRef = {
    id: base.squad.id, name: base.squad.name, timezone: base.squad.timezone,
    crest: squadCrest(base.squad.crest, base.squad.crestPrimary, base.squad.crestSecondary),
  };
  const awayRef = awaySquad && !awaySquadUnavailable ? {
    id: awaySquad.id, name: awaySquad.name, timezone: awaySquad.timezone,
    crest: squadCrest(awaySquad.crest, awaySquad.crestPrimary, awaySquad.crestSecondary),
  } : null;
  const awardRows = base.match.ratingsRevealedAt === null
    ? []
    : await db.select({ candidatePlayerId: matchMvpAwards.candidateMatchPlayerId })
        .from(matchMvpAwards)
        .where(eq(matchMvpAwards.matchId, matchId));
  const awardedIds = new Set(awardRows.map((award) => award.candidatePlayerId));
  const acceptedSquadContest = base.match.awaySquadAcceptedAt !== null &&
    base.match.awaySquadDeclinedAt === null && awayRef !== null;
  const mvpContests = acceptedSquadContest
    ? [homeRef, awayRef]
    : [null];
  const recordedAttendance = players.some(player => player.checkedInAt !== null || player.attendance === "present" || player.attendance === "late");
  const mvpResult = !recordedAttendance || (status !== "completed" && status !== "settled")
    ? null
    : base.match.ratingsRevealedAt === null
      ? { status: "pending" as const }
      : {
          status: "revealed" as const,
          contests: mvpContests.map((squad) => {
            const winners = projectedPlayers
              .filter((player) => awardedIds.has(player.id) &&
                (squad === null || player.squadId === squad.id))
              .map((player) => ({
                playerId: player.id,
                userId: player.userId,
                displayName: player.displayName,
                avatarUrl: player.avatarUrl,
              }));
            return {
              squad,
              outcome: winners.length === 0
                ? { status: "not_enough" as const }
                : { status: "awarded" as const, winners },
            };
          }),
        };
  const [offerController] = await db.select({ id: squadMembers.id }).from(squadMembers)
    .where(and(eq(squadMembers.squadId, base.match.squadId), eq(squadMembers.userId, userId),
      inArray(squadMembers.role, ["owner", "manager"])));
  const headToHead = context.viewerSquadId && awayRef
    ? await loadSquadHeadToHead(
        db,
        context.viewerSquadId,
        context.viewerSquadId === homeRef.id ? awayRef : homeRef,
        now,
      )
    : null;
  const clockEvent = base.match.endedAt ? await latestClockEvent(db, base.match.id) : null;
  const undoUntil = manualFullTimeUndoUntil(base.match, clockEvent);
  const [endedActor] = clockEvent?.kind === "match.ended" && clockEvent.userId
    ? await db.select({ name: users.name, displayName: profiles.displayName, nickname: profiles.nickname,
        suspendedAt: profiles.suspendedAt }).from(users).leftJoin(profiles, eq(profiles.userId, users.id))
        .where(eq(users.id, clockEvent.userId)) : [];
  const automaticEnd = !!clockEvent?.payload && typeof clockEvent.payload === "object" &&
    "automatic" in clockEvent.payload && clockEvent.payload.automatic === true;
  const notPlayed = await notPlayedState(db, base.match);
  const hiddenAt = base.match.cancelledAt ? await hiddenHistoryState(db, matchId) : null;
  const removalAt = base.match.cancelledAt && authority.canManageMatch && !hiddenAt
    ? historyRemovalAvailableAt(base.match.cancelledAt, notPlayed?.createdAt) : null;
  const venueHistory = options.venueHistory ?? await loadVenueHistory(db, matchId);
  const detail: MatchDetail = {
    hiddenFromHistoryAt: hiddenAt?.toISOString() ?? null,
    endedBy: clockEvent?.kind === "match.ended" ? {
      userId: clockEvent.userId,
      displayName: automaticEnd ? "Automatic safety close" : endedActor?.suspendedAt
        ? "Unavailable player" : footballDisplayName({ displayName: endedActor?.displayName ?? endedActor?.name ?? "Match controller", nickname: endedActor?.nickname }),
      automatic: automaticEnd,
    } : null,
    fullTimeUndoUntil: undoUntil?.toISOString() ?? null,
    notPlayedAt: notPlayed?.createdAt.toISOString() ?? null,
    attendanceUnrecorded: (status === "completed" || status === "settled") && !recordedAttendance,
    ratingsRevealedAt: recordedAttendance ? base.match.ratingsRevealedAt?.toISOString() ?? null : null,
    ratingsRevealAt: base.match.ratingsRevealAt?.toISOString() ?? null,
    podiumCardVersion: base.match.ratingsRevealedAt !== null && !options.skipCardVersions
      ? (await loadPodiumCardData(db, base.match.slug, now))?.version ?? null : null,
    venueHistory,
    latestVenueChange: [...venueHistory].reverse().find(change => change.to.id === base.venue.id) ?? null,
    organizerTrail,
    organizerName,
    organizerSquadContacts,
    organizerCheckInCounts,
    headToHead,
    resultCardVersion: (status === "completed" || status === "settled") && !options.skipCardVersions
      ? (await loadResultCardData(db, base.match.slug, now))?.version ?? null : null,
    opponentName: base.match.opponentName,
    title: base.match.title,
    result,
    id: base.match.id,
    slug: base.match.slug,
    status,
    squad: homeRef,
    awaySquad: awayRef,
    opponentResponse: opponentStatus === null ? null : {
      status: opponentStatus,
      respondedAt: (base.match.awaySquadAcceptedAt ?? base.match.awaySquadDeclinedAt)?.toISOString() ?? null,
    },
    organizerId: base.match.organizerUserId,
    homeSquadResponse: homeStatus === null ? null : {
      status: homeStatus,
      respondedAt: (base.match.homeSquadAcceptedAt ?? base.match.homeSquadDeclinedAt)?.toISOString() ?? null,
    },
    invitationState: opponentStatus === null ? null : {
      isOpen: opponentStatus === "pending" && base.match.cancelledAt === null && now < base.match.kickoffAt,
      closesAt: base.match.kickoffAt.toISOString(),
      confirmation: opponentStatus === "pending" && now >= base.match.kickoffAt ? "unconfirmed" : opponentStatus,
    },
    squadMatchSettings: base.match.homeMinPlayers === null ? null : {
      homeMinPlayers: base.match.homeMinPlayers,
      awayMinPlayers: base.match.awayMinPlayers,
      homeConfirmed: confirmedPlayers.filter(player => player.squadId === base.match.squadId).length,
      awayConfirmed: confirmedPlayers.filter(player => player.squadId === base.match.awaySquadId).length,
      homeSharesLineup: base.match.homeSharesLineup === true,
      awaySharesLineup: base.match.awaySharesLineup === true,
      revision: base.match.squadSettingsRevision,
    },
    hostId: base.match.hostId,
    venue: {
      id: base.venue.id,
      name: base.venue.name,
      area: base.venue.area,
      lat: base.venue.lat,
      lng: base.venue.lng,
      checkinRadiusM: base.venue.checkinRadiusM,
    },
    kickoffAt: base.match.kickoffAt.toISOString(),
    durationMin: base.match.durationMin,
    endedAt: base.match.endedAt?.toISOString() ?? null,
    minPlayers: base.match.minPlayers,
    maxPlayers: base.match.maxPlayers,
    lockedAt: base.match.lockedAt?.toISOString() ?? null,
    teamMode: base.match.teamMode,
    notes: base.match.notes,
    counts: {
      confirmed: confirmedPlayers.length,
      comingLater: players.filter(comingLater).length,
      guestsPending: guestsPendingCount(players),
      expectedTurnout: rates.length === 0 ? null : expectedTurnout(rates),
      checkedIn: players.filter((player) => player.checkedInAt !== null).length,
      // #279 fix 1. Counted over the list this detail exposes as `players` — `projectedPlayers`,
      // a one-to-one map of the roster — so a summary answers exactly what Home used to read off it.
      attended: projectedPlayers.filter((player) => player.checkedInAt !== null
        || player.attendance === "present" || player.attendance === "late").length,
    },
    players: projectedPlayers,
    dayRanking: options.skipCardVersions ? undefined : authority.isOrganizer ? null : await loadDayRanking(db, {
      id: matchId, status, players: projectedPlayers,
      ratingsRevealedAt: recordedAttendance && base.match.cancelledAt === null ? base.match.ratingsRevealedAt?.toISOString() ?? null : null,
    }, userId, now),
    roles,
    ratingReceived,
    recapRatings: await loadRecapRatings(db, {
      id: matchId, status, players: projectedPlayers,
      ratingsRevealedAt: base.match.cancelledAt === null ? base.match.ratingsRevealedAt?.toISOString() ?? null : null,
    }, now, userId),
    mvpResult,
    lineup: {
      preference: base.match.homeMinPlayers === null ? null : {
        accountMode: account?.mode ?? "both", overrideMode: override?.mode ?? null, revision: account?.revision ?? 0,
      },
      revision: base.match.lineupRevision,
      generatedAt: base.match.lineupGeneratedAt?.toISOString() ?? null,
      updatedAt: base.match.lineupUpdatedAt?.toISOString() ?? null,
      controllerEditingClosesAt: controllerLineupClosesAt({ ...base.match, status })?.toISOString() ?? null,
      afterFullTimeEdit: afterFullTimeEdit ? {
        at: afterFullTimeEdit.createdAt.toISOString(),
        displayName: afterFullTimeEdit.suspendedAt ? "Unavailable player"
          : footballDisplayName({ displayName: afterFullTimeEdit.displayName ?? afterFullTimeEdit.actorName ?? "Match controller", nickname: afterFullTimeEdit.nickname }),
      } : null,
      generated: currentLineupEvent?.kind === "lineup.generated",
      isStale: base.match.lineupGeneratedAt !== null &&
        lineupRosterIsStale(eligibleLineupIds, assignedLineupIds),
      teamColours: { a: base.match.teamAColour, b: base.match.teamBColour },
    },
    viewer: {
      viewerSquadId: context.viewerSquadId,
      sideSelectionNeeded: context.selectionNeeded,
      lineupView: null,
      lineupPreferenceRevision: null,
      isHost: base.match.hostId === userId,
      canManageMatch: authority.canManageMatch,
      canCancelMatch: authority.canManageMatch && status !== "draft" && status !== "cancelled" &&
        base.match.endedAt === null && now < base.match.kickoffAt,
      canEndMatch: authority.canManageMatch && status === "live" && base.match.endedAt === null,
      canUndoFullTime: authority.canManageMatch && undoUntil !== null && now < undoUntil && now >= base.match.endedAt!,
      canMarkNotPlayed: authority.canManageMatch && status !== "cancelled" && status !== "draft" && now >= base.match.kickoffAt,
      historyRemovalAvailableAt: removalAt?.toISOString() ?? null,
      canRemoveFromHistory: canRemoveFromHistory({ cancelled: base.match.cancelledAt != null,
        controller: authority.canManageMatch, hiddenAt, availableAt: removalAt, now }),
      canUndoNotPlayed: authority.canManageMatch && notPlayed !== null &&
        now.getTime() < notPlayed.createdAt.getTime() + NOT_PLAYED_UNDO_MS,
      canManageGuests: authority.canManageRoster,
      canAddPlayer: authority.canManageRoster && !["draft", "settled", "cancelled"].includes(status) &&
        (now < base.match.kickoffAt || (base.match.ratingsRevealedAt === null && now < (base.match.ratingsRevealAt ?? new Date((base.match.endedAt ?? new Date(base.match.kickoffAt.getTime() + base.match.durationMin*60_000)).getTime() + RATING_WINDOW_MS)))),
      isOrganizer: authority.isOrganizer,
      canOfferOrganizer: base.match.organizerUserId === null && base.match.awaySquadId !== null &&
        (base.match.organizerOfferUserId === null || !pendingOrganizerOfferAvailable) &&
        base.match.resultRevision === 0 &&
        base.match.cancelledAt === null && activeResultSides && offerController !== undefined,
      canAcceptOrganizerOffer: base.match.organizerOfferUserId === userId &&
        pendingOrganizerOfferAvailable &&
        base.match.organizerUserId === null && base.match.resultRevision === 0 &&
        base.match.cancelledAt === null && activeResultSides,
      canStepDownOrganizer: authority.isOrganizer && base.match.resultRevision === 0 &&
        base.match.cancelledAt === null && activeResultSides,
      canRespondForHomeSquad: authority.canRespondForHomeSquad,
      canRespondForAwaySquad: authority.canRespondForAwaySquad,
      canConvertToInSquad: authority.canConvertToInSquad,
      canRemindSquad: reminderAvailability.canRemind,
      canPingSquadMember: reminderAvailability.canPingMember,
      remindSquadId: reminderAvailability.squadId,
      remindSquadAvailableAt: reminderAvailability.nextAvailableAt?.toISOString() ?? null,
      canReportResult:
        canReportMatchResult({
          organizerUserId: base.match.organizerUserId,
        }, userId, authority) && base.match.resultRevision === 0 &&
        resultSidesReady && base.match.cancelledAt === null &&
        now >= matchEndsAt(base.match) &&
        now < new Date(matchEndsAt(base.match).getTime() + RESULT_WINDOW_MS),
      canCorrectResult:
        canReportMatchResult({
          organizerUserId: base.match.organizerUserId,
        }, userId, authority) && base.match.resultRevision > 0 &&
        resultSidesReady && base.match.cancelledAt === null && reportWindowOpen,
      canDisputeResult:
        canChallengeMatchResult({
          organizerUserId: base.match.organizerUserId,
          resultReportedBy: base.match.resultReportedBy,
        }, challengeAuthority) && base.match.resultRevision > 0 &&
        resultSidesAccepted && base.match.cancelledAt === null &&
        activeResultSides && base.match.resultDisputedAt === null && challengeWindowOpen,
      canWithdrawResultDispute:
        controlsDisputeOwner && base.match.resultRevision > 0 &&
        resultSidesAccepted && base.match.cancelledAt === null &&
        activeResultSides && base.match.resultDisputedAt !== null && challengeWindowOpen,
      canEditLineup: authority.canManageRoster,
      rsvp: viewerPlayer?.rsvp ?? null,
      isOnBench: Boolean(viewerPlayer && comingLater(viewerPlayer) && viewerPlayer.lineupSlot === null) || (base.match.lineupGeneratedAt !== null &&
        viewerPlayer !== undefined && lineupEligible(viewerPlayer) &&
        viewerPlayer.team === null && viewerPlayer.lineupSlot === null),
      canCheckIn:
        canCheckInStatus &&
        Boolean(viewerPlayer && viewerPlayer.isVerified && (viewerPlayer.rsvp === "in" || viewerPlayer.rsvp === "conditional")) &&
        viewerPlayer?.checkedInAt === null &&
        now >= checkinOpens &&
        now < checkinCloses,
      hasCheckedIn: viewerPlayer?.checkedInAt !== null && viewerPlayer !== undefined,
      // CV-78. Already on the row; `hasCheckedIn` could not tell a no-show from an unrecorded match.
      attendance: viewerPlayer?.attendance ?? "unknown",
      /**
       * **CV-85. The read path the contract never had.** `ratings` held these rows the whole
       * time; nothing could ask for them, so the rating screen reopened blank and looked as
       * though a submission had been lost. Scoped to this viewer's own rows — the double-blind
       * window means nobody sees anybody else's until the reveal.
       *
       * Converted to stars here rather than on the client, so the engine's units stop at the
       * server boundary and only one place knows the mapping.
       */
      ratingsGiven: viewerRatings.flatMap((rating) => {
        const row = playerRows.find((player) => player.matchPlayer.userId === rating.rateeId);
        return row
          ? [{ playerId: row.matchPlayer.id, stars: engineScoreToRatingStars(rating.overall) }]
          : [];
      }),
      /**
       * CV-131. `canRate` answers "is the window open"; this answers "has this person answered".
       * Home needs the second to know when to stop prompting, and `ratingsGiven` below cannot
       * serve it because the prompt reads summaries, not details.
       */
      hasRatedTeammates: viewerRatings.length > 0,
      newPlayersToRate: viewerRatingWindowOpen ? newPlayersToRate({
        lastSubmittedAt: lastRatingAt,
        ratedUserIds: new Set(viewerRatings.map(row => row.rateeId)),
        candidates: projectedPlayers.map(player => ({
          userId: player.userId,
          eligible: player.showAsRatingCandidateToViewer === true,
          addedAt: playerViewById.get(player.id)?.matchPlayer.createdAt.getTime() ?? null,
          presentAt: player.attendanceVouchedBy ? Date.parse(player.attendanceVouchedBy.at)
            : player.checkedInAt ? Date.parse(player.checkedInAt) : null,
        })),
      }) : 0,
      ratingsReceivedCount: viewerRatingWindowOpen && viewerPlayer && attended(viewerPlayer)
        ? new Set(receivedWhileOpen.map((row) => row.raterId)).size : null,
      hasRatingCandidates: projectedPlayers.some((player) =>
        player.showAsRatingCandidateToViewer === true),
      canRate: viewerRatingWindowOpen,
      canVoteMvp: viewerRatingWindowOpen && projectedPlayers.some((player) =>
        player.showAsMvpCandidateToViewer === true),
      hasVotedMvp: viewerMvpVote !== undefined,
      mvpVotePlayerId: viewerMvpVote?.candidatePlayerId ?? null,
    },
  };
  return projectSquadMatchDetail(detail, {
    context, homeSource: base.match.homeLineupSource, awaySource: base.match.awayLineupSource,
    awaySquadId: base.match.awaySquadId ?? undefined, awayAvailable: !awaySquadUnavailable,
    accountMode: account?.mode ?? "both", overrideMode: override?.mode ?? null,
  });
}

function summary(detail: MatchDetail): MatchSummary {
  return {
    endedBy: detail.endedBy ?? null,
    fullTimeUndoUntil: detail.fullTimeUndoUntil ?? null,
    notPlayedAt: detail.notPlayedAt ?? null,
    attendanceUnrecorded: detail.attendanceUnrecorded ?? false,
    ratingsRevealedAt: detail.ratingsRevealedAt ?? null,
    ratingsRevealAt: detail.ratingsRevealAt ?? null,
    title: detail.title ?? null,
    resultCardVersion: detail.resultCardVersion ?? null,
    result: detail.result,
    latestVenueChange: detail.latestVenueChange ?? null,
    resultTeamColours: !detail.awaySquad && !detail.opponentName && detail.result?.status === "final"
      ? detail.lineup.teamColours : null,
    id: detail.id,
    slug: detail.slug,
    status: detail.status,
    squad: detail.squad,
    opponentName: detail.opponentName ?? null,
    awaySquad: detail.awaySquad ?? null,
    opponentResponse: detail.opponentResponse ?? null,
    organizerId: detail.organizerId ?? null,
    homeSquadResponse: detail.homeSquadResponse ?? null,
    squadMatchSettings: detail.squadMatchSettings ?? null,
    invitationState: detail.invitationState ?? null,
    hostId: detail.hostId,
    venue: detail.venue,
    kickoffAt: detail.kickoffAt,
    durationMin: detail.durationMin,
    endedAt: detail.endedAt ?? null,
    minPlayers: detail.minPlayers,
    maxPlayers: detail.maxPlayers,
    lockedAt: detail.lockedAt,
    teamMode: detail.teamMode,
    notes: detail.notes,
    counts: detail.counts,
    viewer: detail.viewer,
  };
}

async function roleWrite(
  db: Db,
  args: { matchId: string; kind: ClaimRoleInput["kind"]; userId: string; action: "claim" | "release" },
): Promise<MatchEffect[]> {
  return db.transaction(async (tx) => {
    const before = await loadMatchForUpdate(tx, args.matchId);
    const now = new Date();
    const statusBefore = deriveStatus(before.facts, before.players, before.roles, now);
    if (statusBefore === "draft") {
      throw new ApiError("rsvp_closed", "Publish the match before changing roles");
    }
    if (statusBefore === "cancelled") {
      throw new ApiError("match_cancelled", "This match was cancelled");
    }
    if (statusBefore === "completed" || statusBefore === "settled") {
      throw new ApiError("rsvp_closed", "Match roles are closed");
    }
    const role = before.roles.find((candidate) => candidate.kind === args.kind);
    if (!role) throw new ApiError("not_found", "Role not found");

    if (args.action === "claim") {
      if (role.claimedBy) throw new ApiError("role_already_claimed", "Role is already claimed");
      const player = before.players.find(
        (candidate) => candidate.userId === args.userId && countsAsConfirmed(candidate),
      );
      if (!player) throw new ApiError("forbidden", "RSVP before claiming a role");
      await tx.update(matchRoles).set({ claimedBy: args.userId, claimedAt: now }).where(
        and(eq(matchRoles.matchId, args.matchId), eq(matchRoles.kind, args.kind)),
      );
    } else {
      if (role.claimedBy !== args.userId) {
        throw new ApiError("forbidden", "Only the claimant can release this role");
      }
      await tx.update(matchRoles).set({ claimedBy: null, claimedAt: null }).where(
        and(eq(matchRoles.matchId, args.matchId), eq(matchRoles.kind, args.kind)),
      );
    }

    const after = await loadMatchForUpdate(tx, args.matchId);
    const statusAfter = deriveStatus(after.facts, after.players, after.roles, now);
    await applyStatusTransition(tx, {
      matchId: args.matchId,
      statusBefore,
      lockedAtBefore: before.facts.lockedAt,
      statusAfter,
      after,
      now,
    });
    await recordEvent(tx, {
      kind: `role.${args.action === "claim" ? "claimed" : "released"}`,
      matchId: args.matchId,
      userId: args.userId,
      payload: { kind: args.kind },
    });
    return effectsOfTransition(statusBefore, statusAfter);
  });
}

function isSquadController(role: string | undefined): boolean {
  return role === "owner" || role === "manager";
}

async function requireSquadController(
  tx: DbLike,
  squadId: string,
  userId: string,
): Promise<void> {
  const [membership] = await tx.select({ role: squadMembers.role })
    .from(squadMembers)
    .innerJoin(squads, eq(squads.id, squadMembers.squadId))
    .where(and(
      eq(squadMembers.squadId, squadId),
      eq(squadMembers.userId, userId),
      isNull(squads.archivedAt),
      isNull(squads.suspendedAt),
    ));
  if (!isSquadController(membership?.role)) {
    throw new ApiError("forbidden", "A squad owner or manager must do that");
  }
}

async function writeOpponentResponse(
  db: Db,
  args: { matchId: string; userId: string; response: "accepted" | "declined"; now?: Date; input?: AcceptSquadMatchInput },
): Promise<{ effects: MatchEffect[]; published: boolean; announceBothSquads: boolean }> {
  return db.transaction(async (tx) => {
    const before = await loadMatchForUpdate(tx, args.matchId);
    const now = args.now ?? new Date();
    const [match] = await tx.select().from(matches).where(eq(matches.id, args.matchId)).for("update");
    if (!match?.awaySquadId) throw new ApiError("not_found", "Squad match not found");
    const authority = await loadSquadMatchAuthority(tx, match, args.userId, now);
    const requestedSideId = args.input?.actingSquadId;
    const eligibleSideIds = match.organizerUserId === null
      ? (authority.controlsAway ? [match.awaySquadId] : [])
      : [
          ...(authority.controlsHome ? [match.squadId] : []),
          ...(authority.controlsAway ? [match.awaySquadId] : []),
        ];
    if (requestedSideId !== undefined && !eligibleSideIds.includes(requestedSideId)) {
      throw new ApiError("forbidden", "You cannot answer for that squad");
    }
    if (requestedSideId === undefined && eligibleSideIds.length > 1) {
      throw new ApiError("validation_failed", "Choose which squad is answering");
    }
    const respondingSquadId = requestedSideId ?? eligibleSideIds[0];
    if (!respondingSquadId) throw new ApiError("forbidden", "A squad owner or manager must do that");
    const isHome = respondingSquadId === match.squadId;
    if ((isHome && (match.homeSquadAcceptedAt || match.homeSquadDeclinedAt)) ||
      (!isHome && (match.awaySquadAcceptedAt || match.awaySquadDeclinedAt))) {
      throw new ApiError("validation_failed", "This invitation already has a response");
    }
    if (match.cancelledAt || match.kickoffAt <= now) {
      throw new ApiError("rsvp_closed", "This invitation is closed");
    }
    const sideMinPlayers = match.organizerUserId === null
      ? args.input?.awayMinPlayers
      : args.input?.minPlayers;
    const otherMinPlayers = isHome ? match.awayMinPlayers : match.homeMinPlayers;
    const settingsRequired = match.organizerUserId !== null || match.homeMinPlayers !== null;
    if (args.response === "accepted" && (
      (settingsRequired && sideMinPlayers === undefined) ||
      (sideMinPlayers !== undefined && otherMinPlayers !== null && !squadAcceptanceFitsCapacity(
        isHome ? sideMinPlayers : otherMinPlayers,
        isHome ? otherMinPlayers : sideMinPlayers,
        match.maxPlayers,
      ))
    )) {
      throw new ApiError("validation_failed", "Choose how many your squad needs before accepting, within the total capacity");
    }

    const statusBefore = deriveStatus(before.facts, before.players, before.roles, now);
    const otherAccepted = isHome ? match.awaySquadAcceptedAt !== null :
      (match.organizerUserId === null || match.homeSquadAcceptedAt !== null);
    const writesSideSettings = match.organizerUserId !== null || match.homeMinPlayers !== null;
    const acceptedUpdate = isHome ? {
      homeSquadAcceptedAt: now,
      homeSquadDeclinedAt: null,
      ...(writesSideSettings ? {
        homeMinPlayers: sideMinPlayers,
        homeSharesLineup: args.input?.shareLineupWithOpponent ?? true,
      } : {}),
    } : {
      awaySquadAcceptedAt: now,
      awaySquadDeclinedAt: null,
      ...(writesSideSettings ? {
        awayMinPlayers: sideMinPlayers,
        awaySharesLineup: args.input?.shareLineupWithOpponent ?? true,
      } : {}),
    };
    const declinedUpdate = isHome ? {
      homeSquadAcceptedAt: null,
      homeSquadDeclinedAt: now,
    } : {
      awaySquadAcceptedAt: null,
      awaySquadDeclinedAt: now,
    };
    await tx.update(matches).set(args.response === "accepted" ? {
      ...acceptedUpdate,
      ...(otherAccepted && otherMinPlayers !== null ? {
        minPlayers: sideMinPlayers! + otherMinPlayers,
        status: "filling" as const,
      } : {}),
      updatedAt: now,
    } : {
      ...declinedUpdate,
      ...(match.organizerUserId !== null ? { status: "cancelled" as const, cancelledAt: now } : {}),
      updatedAt: now,
    }).where(eq(matches.id, args.matchId));
    await recordEvent(tx, {
      kind: `match.opponent_${args.response}`,
      matchId: args.matchId,
      userId: args.userId,
      payload: { squadId: respondingSquadId },
    });
    if (args.response === "accepted" && otherAccepted) {
      await recordEvent(tx, { kind: "match.published", matchId: args.matchId, userId: args.userId });
    }

    const after = await loadMatchForUpdate(tx, args.matchId);
    const statusAfter = deriveStatus(after.facts, after.players, after.roles, now);
    await applyStatusTransition(tx, {
      matchId: args.matchId,
      statusBefore,
      lockedAtBefore: before.facts.lockedAt,
      statusAfter,
      after,
      now,
    });
    return {
      effects: effectsOfTransition(statusBefore, statusAfter),
      published: args.response === "accepted" && otherAccepted,
      // Capture under the row lock: a previously published call may gain an organizer later.
      announceBothSquads: match.organizerUserId !== null && match.status === "draft",
    };
  });
}

async function convertSquadMatchToOrdinary(
  db: Db,
  args: { matchId: string; userId: string; input: ConvertSquadMatchInput; now?: Date },
): Promise<void> {
  await db.transaction(async (tx) => {
    const before = await loadMatchForUpdate(tx, args.matchId);
    const now = args.now ?? new Date();
    const [match] = await tx.select().from(matches).where(eq(matches.id, args.matchId)).for("update");
    if (!match?.awaySquadId) throw new ApiError("not_found", "Squad match not found");
    if (match.organizerUserId !== null) {
      throw new ApiError("forbidden", "An organiser fixture cannot become an in-squad ball");
    }
    if (match.hostId !== args.userId) {
      await requireSquadController(tx, match.squadId, args.userId);
    }
    if (match.awaySquadAcceptedAt !== null || match.lockedAt !== null) {
      throw new ApiError("validation_failed", "An accepted or locked match cannot be converted");
    }
    if (match.cancelledAt || match.kickoffAt <= now) {
      throw new ApiError("rsvp_closed", "This match can no longer be converted");
    }

    const awayRows = await tx.select({ id: matchPlayers.id })
      .from(matchPlayers)
      .where(and(eq(matchPlayers.matchId, args.matchId), eq(matchPlayers.squadId, match.awaySquadId)));
    if (awayRows.length > 0) {
      await tx.delete(matchPlayers).where(and(
        eq(matchPlayers.matchId, args.matchId),
        eq(matchPlayers.squadId, match.awaySquadId),
      ));
    }
    await tx.update(matchPlayers).set({ squadId: null, updatedAt: now })
      .where(eq(matchPlayers.matchId, args.matchId));
    await tx.update(matches).set({
      awaySquadId: null,
      organizerUserId: null,
      homeSquadAcceptedAt: null,
      homeSquadDeclinedAt: null,
      awaySquadAcceptedAt: null,
      awaySquadDeclinedAt: null,
      homeMinPlayers: null, awayMinPlayers: null, homeSharesLineup: null, awaySharesLineup: null,
      homeLineupSource: null, awayLineupSource: null, squadSettingsRevision: 0,
      teamMode: args.input.teamMode,
      updatedAt: now,
    }).where(eq(matches.id, args.matchId));
    await recordEvent(tx, {
      kind: "match.opponent_converted",
      matchId: args.matchId,
      userId: args.userId,
      payload: { awaySquadId: match.awaySquadId, removedPlayerIds: awayRows.map((row) => row.id) },
    });

    const statusBefore = deriveStatus(before.facts, before.players, before.roles, now);
    const after = await loadMatchForUpdate(tx, args.matchId);
    const statusAfter = deriveStatus(after.facts, after.players, after.roles, now);
    await applyStatusTransition(tx, {
      matchId: args.matchId,
      statusBefore,
      lockedAtBefore: before.facts.lockedAt,
      statusAfter,
      after,
      now,
    });
  });
}

export function createMatchService(db: Db = getDb()): MatchService {
  return {
    async list(userId, supportsTwoSidedResultDisputes = false, supportsAppMode = false,
      supportsSocialPlatform = true) {
      const [account] = supportsAppMode
        ? await db.select({ appMode: profiles.appMode }).from(profiles)
            .where(eq(profiles.userId, userId)).limit(1)
        : [{ appMode: "playing" as const }];
      const modeFilter = !supportsAppMode
        ? undefined
        : account?.appMode === "organizing"
          ? eq(matches.organizerUserId, userId)
          : or(
              isNull(matches.organizerUserId),
              ne(matches.organizerUserId, userId),
              inArray(matches.id, db.select({ matchId: matchPlayers.matchId })
                .from(matchPlayers)
                .where(eq(matchPlayers.userId, userId))),
            );
      const rows = await db
        // `status` joins the projection for #279 fix 2: it decides which single row gets a
        // share-card stamp. The cached column, not a derived status — `list` already filters on
        // it one line down, and the cost of it being stale here is one card cached for 60
        // seconds instead of a year, never a wrong card.
        .select({ id: matches.id, hostId: matches.hostId, status: matches.status })
        .from(matches)
        .innerJoin(squads, eq(squads.id, matches.squadId))
        .where(and(
          ne(matches.status, "draft"),
          visibleInHistory(db),
          isNull(squads.suspendedAt),
          visibleToViewer(db, userId),
          modeFilter,
        ))
        .orderBy(asc(matches.kickoffAt));
      const hostedDrafts = await db
        .select({ id: matches.id })
        .from(matches)
        .innerJoin(squads, eq(squads.id, matches.squadId))
        .where(and(
          eq(matches.status, "draft"),
          visibleInHistory(db),
          isNull(squads.suspendedAt),
          modeFilter,
          or(
            eq(matches.hostId, userId),
            eq(matches.organizerOfferUserId, userId),
            inArray(matches.squadId, db.select({ squadId: squadMembers.squadId })
              .from(squadMembers)
              .where(and(eq(squadMembers.userId, userId), inArray(squadMembers.role, ["owner", "manager"])))),
            inArray(matches.awaySquadId, db.select({ squadId: squadMembers.squadId })
              .from(squadMembers)
              .where(and(eq(squadMembers.userId, userId), inArray(squadMembers.role, ["owner", "manager"])))),
          ),
        ))
        .orderBy(asc(matches.kickoffAt));
      const visibleRows = excludeDemoMatches(rows);
      /**
       * **#279 fix 2. One card stamp per list, not one per match.**
       *
       * Home draws exactly one played-result card — the latest — and that is the only summary
       * whose `resultCardVersion` is read. Every other finished match in the list was paying ~16
       * queries to produce a hash nothing asked for, and `rows` is ordered by kickoff, so the
       * last finished row is the one Home will show.
       *
       * **Kept rather than dropped entirely** because the stamp is what makes the OG image
       * cacheable as `immutable`; without it the banner's poster falls back to a 60-second cache
       * and is re-rendered far more often. Keeping it for the one card that is actually displayed
       * preserves that and discards the rest.
       */
      const stamped = [...visibleRows].reverse()
        .find((row) => row.status === "completed" || row.status === "settled")?.id ?? null;
      const venueHistories = await loadVenueHistories(db, [...hostedDrafts, ...visibleRows].map(row => row.id));
      return Promise.all([...hostedDrafts, ...visibleRows]
        .map(async (row) => summary(await loadDetail(db, row.id, userId, {
          allowUnavailableAwaySquad: true,
          supportsTwoSidedResultDisputes,
          supportsSocialPlatform,
          skipCardVersions: row.id !== stamped,
          venueHistory: venueHistories.get(row.id) ?? [],
        }))));
    },

    get(matchId, userId, sideSquadId, supportsTwoSidedResultDisputes = false,
      supportsSocialPlatform = true) {
      return loadDetail(db, matchId, userId, {
        sideSquadId, supportsTwoSidedResultDisputes, supportsSocialPlatform,
      });
    },

    /**
     * **Resolves the slug to an id and then reuses `loadDetail`**, rather than growing a
     * second loader that takes either. One code path builds a `MatchDetail`, so the
     * visibility rule, the counts and the viewer block cannot drift between the two ways in —
     * which is the drift this repo has spent the week removing everywhere else.
     *
     * A slug that matches nothing answers `not_found` from here; a draft the viewer does not
     * host answers `not_found` from `loadDetail`. Same code either way, deliberately: telling
     * somebody a match exists but is not theirs to see is information the public poster is
     * built to withhold.
     */
    async getBySlug(slug, userId, sideSquadId, supportsTwoSidedResultDisputes = false,
      supportsSocialPlatform = true) {
      const [match] = await db
        .select({ id: matches.id })
        .from(matches)
        .where(eq(matches.slug, slug));
      if (!match) throw new ApiError("not_found", "Match not found");
      return loadDetail(db, match.id, userId, {
        sideSquadId, supportsTwoSidedResultDisputes, supportsSocialPlatform,
      });
    },

    async create(input, userId) {
      input = { ...input, durationMin: OPEN_MATCH_CAP_MIN };
      const parsed = createMatchInput.safeParse(input);
      if (!parsed.success) throw new ApiError("validation_failed", "Invalid match input");
      input = parsed.data;
      const opponentName = input.opponentName == null ? null : acceptableName(input.opponentName, "Opponent name");
      const title = input.title == null ? null : acceptableText(input.title, "Title");
      const notes = input.notes == null ? null : acceptableText(input.notes, "Notes");
      if (input.maxPlayers !== null && input.maxPlayers < input.minPlayers) {
        throw new ApiError("validation_failed", "Maximum players cannot be below the lock threshold");
      }
      const now = new Date();
      const kickoffAt = new Date(input.kickoffAt);
      assertCreateTiming(kickoffAt, now, input.durationMin);
      await assertVenueAvailableToActor(db, input.venueId, userId);
      /**
       * Resolved before anything is written, because it throws when the reminder
       * transport is misconfigured and it used to be called *after* the transaction
       * committed — outside the try/catch below that deletes a half-made match.
       *
       * That cost real rows. On 2026-08-15 `QSTASH_TOKEN` was unset in production, so
       * two matches were committed, the config assertion threw on the next line, no
       * cleanup ran, and the host was told creation had failed while both matches sat
       * in the database. Reminders are mandatory, so refusing is right; refusing after
       * writing is not.
       */
      const qstash = qstashClientFromEnv();
      const id = crypto.randomUUID();
      await db.transaction(async (tx) => {
        const squadId = await resolveCreateSquad(tx, userId, input.squadId);
        await tx.insert(matches).values({
          id,
          slug: crypto.randomUUID().replaceAll("-", "").slice(0, 12),
          squadId,
          hostId: userId,
          venueId: input.venueId,
          kickoffAt,
          durationMin: input.durationMin,
          minPlayers: input.minPlayers,
          maxPlayers: input.maxPlayers,
          teamMode: input.teamMode,
          title,
          notes,
          opponentName,
          ratingsRevealAt: scheduledRatingRevealAt(kickoffAt, input.durationMin),
          // Calling a ball is the publish action. Keep draft support for legacy rows and
          // a possible future save-for-later flow, but never create an unreachable draft
          // through today's one-step API.
          status: "filling",
        });
        await tx.insert(matchPlayers).values({
          matchId: id,
          userId,
          rsvp: "in",
          firstCommittedAt: now, commitmentTracked: true,
          source: "app",
          isVerified: true,
        });
        if (input.requiredRoles.length > 0) {
          await tx.insert(matchRoles).values(
            [...new Set(input.requiredRoles)].map((kind) => ({ matchId: id, kind, isRequired: true })),
          );
        }
        await recordEvent(tx, { kind: "match.created", matchId: id, userId });
        await recordEvent(tx, {
          kind: "rsvp.in",
          matchId: id,
          userId,
          payload: { requested: "in", granted: "in", reason: "host_created_match" },
        });
        await recordEvent(tx, { kind: "match.published", matchId: id, userId });
        await refreshProvisionalAutomaticLineup(tx, id, now);
      });
      if (qstash) {
        try {
          await scheduleMatchReminders(db, qstash, {
            matchId: id,
            kickoffAt,
            durationMin: input.durationMin,
            now,
          });
        } catch (error) {
          // Creating a match is one user action. Do not leave an unusable match behind
          // when its mandatory reminder pair could not be registered.
          await db.delete(matches).where(eq(matches.id, id));
          throw error;
        }
      }
      // Creation and mandatory reminder scheduling are both complete. Notify only now: if
      // scheduling failed above, the compensating delete means there is no match to announce.
      await notifyMatchCreated(db, bestEffortApnsSender(), id, userId);
      return loadDetail(db, id, userId);
    },

    async createSquadMatch(input, userId, competition) {
      input = { ...input, durationMin: OPEN_MATCH_CAP_MIN };
      const title = input.title == null ? null : acceptableText(input.title, "Title");
      const notes = input.notes == null ? null : acceptableText(input.notes, "Notes");
      const asOrganizer = input.asOrganizer === true;
      if (competition !== undefined && !asOrganizer) {
        throw new ApiError("validation_failed", "A competition fixture requires a neutral organiser");
      }
      if (!asOrganizer && (input.homeMinPlayers === undefined ||
        !squadCreationFitsCapacity(input.homeMinPlayers, input.maxPlayers))) {
        throw new ApiError("validation_failed", "Choose a home threshold that leaves capacity for the opponent");
      }
      if (input.homeSquadId === input.awaySquadId) {
        throw new ApiError("squad_not_found", "Opponent squad not found");
      }
      const now = new Date();
      const kickoffAt = new Date(input.kickoffAt);
      assertCreateTiming(kickoffAt, now, input.durationMin);
      await assertVenueAvailableToActor(db, input.venueId, userId);
      const qstash = qstashClientFromEnv();
      const id = crypto.randomUUID();

      if (competition !== undefined) {
        await db.transaction((tx) => insertCompetitionFixture(tx, {
          id,
          input,
          organizerUserId: userId,
          competition,
          title,
          notes,
          kickoffAt,
        }));
        if (qstash) {
          try {
            await scheduleMatchReminders(db, qstash, {
              matchId: id,
              kickoffAt,
              durationMin: input.durationMin,
              now,
            });
          } catch (error) {
            await db.delete(matches).where(eq(matches.id, id));
            throw error;
          }
        }
        // Carried acceptances make this a published fixture, not a neutral draft.
        await notifySquadMatchAccepted(db, bestEffortApnsSender(), id, userId, true);
        // The notifier itself also verifies carried acceptance, keeping direct callers safe.
        await notifySquadMatchInvited(db, bestEffortApnsSender(), id, userId);
        return loadDetail(db, id, userId);
      }

      await db.transaction(async (tx) => {
        const sideIds = [input.homeSquadId, input.awaySquadId].sort();
        const sides = asOrganizer
          ? await loadOrganizerFixtureSquads(tx, sideIds, userId)
          : await tx.select().from(squads)
              .where(inArray(squads.id, sideIds))
              .orderBy(asc(squads.id))
              .for("update");
        const home = sides.find((squad) => squad.id === input.homeSquadId);
        const away = sides.find((squad) => squad.id === input.awaySquadId);
        if (!home || home.archivedAt !== null || home.suspendedAt !== null) {
          throw new ApiError("squad_not_found", "Home squad not found");
        }
        const memberships = asOrganizer ? [] : await tx.select({ squadId: squadMembers.squadId })
          .from(squadMembers)
          .where(and(eq(squadMembers.userId, userId), inArray(squadMembers.squadId, sideIds)));
        if (!asOrganizer && !memberships.some((membership) => membership.squadId === home.id)) {
          throw new ApiError("not_a_squad_member", "Join the home squad before calling this match");
        }
        if (!away || away.archivedAt !== null || away.suspendedAt !== null || away.visibility !== "public" ||
          (asOrganizer && home.visibility !== "public")) {
          throw new ApiError("squad_not_found", "Opponent squad not found");
        }

        await tx.insert(matches).values({
          id,
          slug: crypto.randomUUID().replaceAll("-", "").slice(0, 12),
          squadId: home.id,
          awaySquadId: away.id,
          hostId: userId,
          organizerUserId: asOrganizer ? userId : null,
          competitionId: null,
          competitionRound: null,
          venueId: input.venueId,
          kickoffAt,
          durationMin: input.durationMin,
          minPlayers: input.homeMinPlayers ?? 2,
          homeMinPlayers: asOrganizer ? null : input.homeMinPlayers,
          awayMinPlayers: null,
          homeSharesLineup: asOrganizer ? null : input.shareLineupWithOpponent ?? true,
          awaySharesLineup: asOrganizer ? null : true,
          homeSquadAcceptedAt: null,
          awaySquadAcceptedAt: null,
          maxPlayers: input.maxPlayers,
          // Side is independent from generated teams. Squad matches begin without a lineup.
          teamMode: "none",
          title,
          notes,
          ratingsRevealAt: scheduledRatingRevealAt(kickoffAt, input.durationMin),
          status: asOrganizer && competition === undefined ? "draft" : "filling",
        });
        if (!asOrganizer) {
          await tx.insert(matchPlayers).values({
            matchId: id,
            squadId: home.id,
            userId,
            rsvp: "in",
          firstCommittedAt: now, commitmentTracked: true,
            source: "app",
            isVerified: true,
          });
        }
        if (input.requiredRoles.length > 0) {
          await tx.insert(matchRoles).values(
            [...new Set(input.requiredRoles)].map((kind) => ({ matchId: id, kind, isRequired: true })),
          );
        }
        await recordEvent(tx, { kind: "match.created", matchId: id, userId });
        await recordEvent(tx, {
          kind: "match.opponent_invited",
          matchId: id,
          userId,
          payload: { homeSquadId: home.id, awaySquadId: away.id },
        });
        if (!asOrganizer) {
          await recordEvent(tx, {
            kind: "rsvp.in",
            matchId: id,
            userId,
            payload: { requested: "in", granted: "in", reason: "host_created_match", squadId: home.id },
          });
          await recordEvent(tx, { kind: "match.published", matchId: id, userId });
        }
      });
      if (qstash) {
        try {
          await scheduleMatchReminders(db, qstash, {
            matchId: id,
            kickoffAt,
            durationMin: input.durationMin,
            now,
          });
        } catch (error) {
          await db.delete(matches).where(eq(matches.id, id));
          throw error;
        }
      }
      // Neutral drafts cannot take RSVPs yet; #259 announces them when both sides accept.
      // Ordinary calls are playable by home members immediately, even with away pending.
      if (!asOrganizer) await notifyMatchCreated(db, bestEffortApnsSender(), id, userId);
      await notifySquadMatchInvited(db, bestEffortApnsSender(), id, userId);
      return loadDetail(db, id, userId);
    },

    async updateVenue(matchId, input, userId) {
      const parsed = updateMatchVenueInput.safeParse(input);
      if (!parsed.success) throw new ApiError('validation_failed', 'Choose a venue');
      const change = await db.transaction(async tx => {
        const loaded = await loadMatchForUpdate(tx, matchId);
        const match = loaded.match;
        if (!match) throw new ApiError('not_found', 'Match not found');
        const now = new Date();
        const authority = await loadSquadMatchAuthority(tx, match, userId, now);
        if (!authority.canManageMatch) throw new ApiError('not_found', 'Match not found');
        if (!canChangeMatchVenue({ ...match, status: deriveStatus(loaded.facts, loaded.players, loaded.roles, now), kickoffAt: match.kickoffAt.toISOString(),
          endedAt: match.endedAt?.toISOString() }, now)) {
          throw new ApiError('validation_failed', 'Location can only change before full time');
        }
        if (match.venueId === parsed.data.venueId) return null;
        await assertVenueAvailableToActor(tx, parsed.data.venueId, userId);
        const [from] = await tx.select({ id: venues.id, name: venues.name }).from(venues).where(eq(venues.id, match.venueId));
        const [to] = await tx.select({ id: venues.id, name: venues.name }).from(venues).where(eq(venues.id, parsed.data.venueId));
        const [actor] = await tx.select({ name: users.name, displayName: profiles.displayName, nickname: profiles.nickname })
          .from(users).leftJoin(profiles, eq(profiles.userId, users.id)).where(eq(users.id, userId));
        if (!from || !to) throw new ApiError('validation_failed', 'Venue is not available');
        const [previous] = await tx.select({ createdAt: events.createdAt }).from(events)
          .where(and(eq(events.matchId, matchId), eq(events.kind, 'match.venue_changed')))
          .orderBy(desc(events.createdAt)).limit(1);
        const changedAt = new Date(Math.max(now.getTime(), (previous?.createdAt.getTime() ?? 0) + 1));
        const changed: VenueChange = { from, to, actorName: footballDisplayName({
          displayName: actor?.displayName ?? actor?.name ?? 'Match controller', nickname: actor?.nickname ?? null }), changedAt: changedAt.toISOString() };
        await tx.update(matches).set({ venueId: to.id, updatedAt: now }).where(eq(matches.id, matchId));
        await recordEvent(tx, { kind: 'match.venue_changed', matchId, userId, createdAt: changedAt,
          payload: { from, to, actorName: changed.actorName } });
        return changed;
      });
      if (change) await notifyMatchVenueChanged(db, bestEffortApnsSender(), matchId, userId, change);
      return loadDetail(db, matchId, userId);
    },

    async updateDetails(matchId, input, userId) {
      const [match] = await db.select().from(matches).where(eq(matches.id, matchId));
      if (!match) throw new ApiError("not_found", "Match not found");
      const authority = await loadSquadMatchAuthority(db, match, userId);
      if (!authority.canManageMatch) throw new ApiError("not_found", "Match not found");
      const title = input.title == null ? null : acceptableText(input.title, "Title");
      const notes = input.notes == null ? null : acceptableText(input.notes, "Notes");
      await db.update(matches).set({ title, notes, updatedAt: new Date() }).where(eq(matches.id, matchId));
      return loadDetail(db, matchId, userId);
    },

    async searchSquadOpponents(homeSquadId, query, userId) {
      const [membership] = await db.select({ id: squadMembers.id })
        .from(squadMembers)
        .innerJoin(squads, eq(squads.id, squadMembers.squadId))
        .where(and(
          eq(squadMembers.squadId, homeSquadId),
          eq(squadMembers.userId, userId),
          isNull(squads.archivedAt),
          isNull(squads.suspendedAt),
        ));
      if (!membership) throw new ApiError("not_a_squad_member", "Join this squad before choosing an opponent");
      return (await searchSquads(db, query)).filter((squad) => squad.id !== homeSquadId);
    },

    async suggestSquadOpponents(homeSquadId, userId) {
      const [membership] = await db.select({ id: squadMembers.id })
        .from(squadMembers)
        .innerJoin(squads, eq(squads.id, squadMembers.squadId))
        .where(and(
          eq(squadMembers.squadId, homeSquadId),
          eq(squadMembers.userId, userId),
          isNull(squads.archivedAt),
          isNull(squads.suspendedAt),
        ));
      if (!membership) throw new ApiError("not_a_squad_member", "Join this squad before choosing an opponent");
      return loadSquadOpponentSuggestions(db, homeSquadId, new Date());
    },

    async matchOffAppOpponentSuggestions(homeSquadId, opponentName, userId) {
      const [membership] = await db.select({ id: squadMembers.id })
        .from(squadMembers)
        .innerJoin(squads, eq(squads.id, squadMembers.squadId))
        .where(and(
          eq(squadMembers.squadId, homeSquadId),
          eq(squadMembers.userId, userId),
          isNull(squads.archivedAt),
          isNull(squads.suspendedAt),
        ));
      if (!membership) throw new ApiError("not_a_squad_member", "Join this squad before choosing an opponent");
      return matchOffAppOpponentSuggestions(db, homeSquadId, opponentName);
    },

    async acceptSquadMatch(matchId, userId, input = {}) {
      const { effects, published, announceBothSquads } = await writeOpponentResponse(db, { matchId, userId, response: "accepted", input });
      if (published) await notifySquadMatchAccepted(db, bestEffortApnsSender(), matchId, userId, announceBothSquads);
      if (isLockEffect(effects)) {
        await notifyMatchLocked(db, bestEffortApnsSender(), matchId);
        await notifyLineupFinalized(db, bestEffortApnsSender(), matchId);
      }
      return loadDetail(db, matchId, userId);
    },

    async declineSquadMatch(matchId, userId, input = {}) {
      await writeOpponentResponse(db, { matchId, userId, response: "declined", input });
      await notifySquadMatchDeclined(db, bestEffortApnsSender(), matchId, userId);
      return loadDetail(db, matchId, userId);
    },

    async convertSquadMatch(matchId, input, userId) {
      await convertSquadMatchToOrdinary(db, { matchId, input, userId });
      return loadDetail(db, matchId, userId);
    },

    async offerOrganizer(matchId, input, userId) {
      await db.transaction(async (tx) => {
        const [match] = await tx.select().from(matches).where(eq(matches.id, matchId)).for("update");
        if (!match) throw new ApiError("not_found", "Match not found");
        await assertOrganizerHandoverSquadsAvailable(tx, match);
        const [controller] = await tx.select({ id: squadMembers.id }).from(squadMembers)
          .where(and(eq(squadMembers.squadId, match.squadId), eq(squadMembers.userId, userId),
            inArray(squadMembers.role, ["owner", "manager"])));
        if (!controller) throw new ApiError("forbidden", "A home owner or manager must offer the organiser role");
        const pendingOfferAvailable = match.organizerOfferUserId === null
          ? false
          : await organizerCandidateAvailable(tx, match.organizerOfferUserId);
        if (match.cancelledAt !== null || match.organizerUserId !== null ||
            (match.organizerOfferUserId !== null && pendingOfferAvailable) || match.resultRevision > 0) {
          throw new ApiError("validation_failed", "This match cannot receive an organiser offer");
        }
        const candidateAvailable = await organizerCandidateAvailable(tx, input.organizerId);
        const [membership] = await tx.select({ id: squadMembers.id }).from(squadMembers)
          .where(and(eq(squadMembers.userId, input.organizerId),
            inArray(squadMembers.squadId, [match.squadId, match.awaySquadId!])));
        const [blocked] = await tx.select({ id: userBlocks.id }).from(userBlocks).where(or(
          and(eq(userBlocks.blockerId, userId), eq(userBlocks.blockedUserId, input.organizerId)),
          and(eq(userBlocks.blockerId, input.organizerId), eq(userBlocks.blockedUserId, userId)),
        ));
        if (!candidateAvailable || membership || blocked) {
          throw new ApiError("validation_failed", "Choose an eligible person outside both squads");
        }
        await tx.update(matches).set({ organizerOfferUserId: input.organizerId, updatedAt: new Date() })
          .where(eq(matches.id, matchId));
      });
      return loadDetail(db, matchId, userId);
    },

    async acceptOrganizerOffer(matchId, userId) {
      await db.transaction(async (tx) => {
        const [match] = await tx.select().from(matches).where(eq(matches.id, matchId)).for("update");
        if (!match) throw new ApiError("not_found", "Match not found");
        await assertOrganizerHandoverSquadsAvailable(tx, match);
        if (match.organizerOfferUserId !== userId || match.organizerUserId !== null ||
            match.cancelledAt !== null || match.resultRevision > 0) {
          throw new ApiError("forbidden", "This organiser offer is not available");
        }
        if (!await organizerCandidateAvailable(tx, userId)) {
          throw new ApiError("validation_failed", "This organiser offer is no longer available");
        }
        const [membership] = await tx.select({ id: squadMembers.id }).from(squadMembers)
          .where(and(eq(squadMembers.userId, userId),
            inArray(squadMembers.squadId, [match.squadId, match.awaySquadId!])));
        if (membership) throw new ApiError("validation_failed", "An organiser cannot belong to either squad in this match");
        await tx.update(matches).set({
          organizerUserId: userId,
          organizerOfferUserId: null,
          homeSquadAcceptedAt: match.homeSquadAcceptedAt ?? new Date(),
          updatedAt: new Date(),
        }).where(eq(matches.id, matchId));
      });
      return loadDetail(db, matchId, userId);
    },

    async stepDownOrganizer(matchId, userId) {
      const prior = await loadDetail(db, matchId, userId);
      await db.transaction(async (tx) => {
        const [match] = await tx.select().from(matches).where(eq(matches.id, matchId)).for("update");
        if (!match || match.organizerUserId !== userId) {
          throw new ApiError("forbidden", "Only the organiser can step down");
        }
        if (match.competitionId !== null) {
          throw new ApiError("validation_failed", "A competition organiser cannot step down from one fixture");
        }
        await assertOrganizerHandoverSquadsAvailable(tx, match);
        if (match.cancelledAt !== null || match.resultRevision > 0) {
          throw new ApiError("validation_failed", "An organiser cannot step down after cancellation or a result");
        }
        await tx.update(matches).set({
          organizerUserId: null,
          organizerOfferUserId: null,
          homeSquadAcceptedAt: null,
          homeSquadDeclinedAt: null,
          status: match.status === "draft" ? "filling" : match.status,
          updatedAt: new Date(),
        }).where(eq(matches.id, matchId));
      });
      return {
        ...prior,
        organizerName: null,
        organizerSquadContacts: null,
        organizerCheckInCounts: null,
        organizerTeamSheets: null,
        // Authority ends inside the transaction. Never carry the pre-write organiser-only trail
        // across that boundary, even though the former organiser no longer has GET visibility.
        organizerTrail: null,
        organizerId: null,
        homeSquadResponse: null,
        status: prior.status === "draft" ? "filling" : prior.status,
        viewer: {
          ...prior.viewer,
          isOrganizer: false,
          canManageMatch: false,
          canStepDownOrganizer: false,
          canAcceptOrganizerOffer: false,
        },
      };
    },

    async publish(matchId, userId) {
      await db.transaction(async (tx) => {
        const loaded = await loadMatchForUpdate(tx, matchId);
        const [match] = await tx.select().from(matches).where(eq(matches.id, matchId));
        if (!match) throw new ApiError("not_found", "Match not found");
        if (match.organizerUserId !== null) {
          throw new ApiError("forbidden", "Both squads must accept an organiser fixture");
        }
        const now = new Date();
        const decision = assertPublishAllowed({
          isHost: match.hostId === userId,
          status: match.status,
          kickoffAt: loaded.facts.kickoffAt,
          now,
        });
        if (decision === "already_published") return;
        await tx.update(matches).set({ status: "filling", updatedAt: now })
          .where(eq(matches.id, matchId));
        await recordEvent(tx, { kind: "match.published", matchId, userId });
      });
      return loadDetail(db, matchId, userId);
    },

    async claimRole(matchId, input, userId) {
      const effects = await roleWrite(db, { matchId, kind: input.kind, userId, action: "claim" });
      if (isLockEffect(effects)) {
        await notifyMatchLocked(db, bestEffortApnsSender(), matchId);
        // CV-137. `applyStatusTransition`'s lock branch runs `generateAutomaticLineupOnLock`
        // unconditionally; this is that generation's own notification, self-gated on `auto` mode.
        await notifyLineupFinalized(db, bestEffortApnsSender(), matchId);
      }
      return loadDetail(db, matchId, userId);
    },

    async releaseRole(matchId, input, userId) {
      const effects = await roleWrite(db, { matchId, kind: input.kind, userId, action: "release" });
      if (isLockEffect(effects)) {
        await notifyMatchLocked(db, bestEffortApnsSender(), matchId);
        // CV-137. Same as claimRole above.
        await notifyLineupFinalized(db, bestEffortApnsSender(), matchId);
      }
      return loadDetail(db, matchId, userId);
    },
  };
}
