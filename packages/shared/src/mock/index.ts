import { extendManualLineup } from "../lineup";
import { resetsArrivalCommitment } from '../arrivals';
import { lateCandidatesHaveBeenSeen } from '../rating/early-reveal';
import { mockReferralApi } from './referrals';
import { recruitingCredit, displayedPlayerBadge, earnedPlayerBadges, RECRUITER_BADGE_THRESHOLD,
  recruitRewardEligible, RECRUIT_CLAWBACK_MS } from '../rating/recruiting';
import type { ApplyReferralInput, ReferralSummary } from '../contract';
import { RATING_WINDOW_MS } from '../types';
import { updateMatchVenueInput, type UpdateMatchVenueInput, type VenueChange } from '../contract';
import { canChangeMatchVenue } from '../match-rules';
import { canRemoveFromHistory, historyRemovalAvailableAt, NOT_PLAYED_UNDO_MS } from '../history-visibility';
import { settledArrivalRating, ratingAdjustment, DAY_RATING_AVERAGING, LEGACY_DAY_RATING_AVERAGING, matchRatingMean, receivedAverageStars, recordedAveraging, type LatenessRatingAudit } from "../rating";
import { arrivalAttendance, defaultVouchArrival, validVouchArrival, arrivalCommitment, comingLater, lineupEligible, validArrangedArrival } from "../arrivals";
import { recapRatingsForMatch } from "../rating/recap";
import { dayRankingForMatch } from '../day-ranking';
import { checkInAttendance, controllerLineupClosesAt, OPEN_MATCH_CAP_MIN, FULL_TIME_UNDO_MS, playerHasArrived } from "../match-rules";
import type {
  AddPlayerInput,
  FeedbackReceipt,
  SubmitFeedbackInput,
  ApiErrorCode,
  CancelMatchInput,
  CreateSquadInput,
  CreateSquadVenueInput,
  VouchAttendanceInput,
  SquadVenue,
  DeleteAccountInput,
  DeleteAccountOutcome,
  LeaveSquadOutcome,
  Squad,
  SquadInvitation,
  SquadPendingInvitation,
  SquadMember,
  SquadSearchResult,
  SquadOpponentSuggestion,
  OffAppOpponentMatch,
  CheckInInput,
  OnMyWayInput,
  ClaimRoleInput,
  CreateMatchInput,
  CreateSquadMatchInput,
  AcceptSquadMatchInput,
  OfferOrganizerInput,
  DeclineSquadMatchInput,
  CreateModerationReportInput,
  ConvertSquadMatchInput,
  GuestTapInInput,
  GenerateLineupInput,
  GenerateSideLineupInput,
  SaveSideLineupInput,
  UpdateSideSharingInput,
  UpdateAccountLineupViewInput,
  UpdateMatchLineupViewInput,
  UpdateMatchDetailsInput,
  MatchDetail,
  MatchResult,
  MatchPlayer,
  MatchSummary,
  MvpVoteSubmission,
  PitchClash,
  PitchClashInput,
  ModerationReport,
  MyProfile,
  SaveLineupInput,
  PlayerSummary,
  PublicMatch,
  ReportMatchResultInput,
  ReviseMatchResultInput,
  PushTokenRegistration,
  RatePlayerInput,
  RatingSubmission,
  RegisterPushTokenInput,
  RenameSquadInput,
  RsvpInput,
  RemindSquadInput,
  SquadReminderResult,
  PingSquadMemberInput,
  TransferHostInput,
  UpdateProfileInput,
  UpdateSquadVisibilityInput,
  UserBlock,
  Venue,
  Competition,
  CompetitionDetail,
  CreateCompetitionInput,
  RespondCompetitionEntryInput,
  ScheduleCompetitionRoundInput,
  CompetitionTiebreakInput,
} from "../contract";
import {
  submitFeedbackInput,
  addPlayerInput,
  createModerationReportInput,
  createMatchInput,
  createSquadInput,
  createSquadVenueInput,
  vouchAttendanceInput,
  correctVouchedArrivalInput,
  guestTapInInput,
  renameSquadInput,
  reportMatchResultInput,
  reviseMatchResultInput,
  updateSquadVisibilityInput,
  updateProfileInput,
  updateAccountLineupViewInput,
  updateMatchLineupViewInput,
  updateMatchDetailsInput,
  pitchClashInput,
  offerOrganizerInput,
  createCompetitionInput,
  respondCompetitionEntryInput,
  scheduleCompetitionRoundInput,
  competitionTiebreakInput,
} from "../contract";
import { knockoutBracket, leagueTable, roundRobin } from "../competition";
import { matchTitle } from "../match-title";
import { canChallengeMatchResult, canReportMatchResult } from "../match-result-authority";
import { containsObjectionableName, containsObjectionableText } from "../moderation/text";

/**
 * The server's `acceptableName`, for the demo. The demo is what App Review opens first, so a name
 * the real app refuses must not be accepted here either (owner, 2026-09-21).
 */
function refuseObjectionableName(value: string | null | undefined, field: string): void {
  if (value != null && containsObjectionableName(value.trim())) {
    throw new ApiClientError("validation_failed", `${field} contains language that is not allowed`);
  }
}
import { expectedTurnout, showRate, punctualityMinutes, reliabilityBadge } from "@campus-ball/shared/reliability";
import { PROVISIONAL_MATCHES } from "../types";
import {
  resolveSquadRosterSide,
  acceptsMatchActions,
  confirmedCount,
  countsAsConfirmed,
  isPastScheduledEnd,
  lineupClosesAt,
  rsvpCountsAsConfirmed,
} from "../match-rules";
import {
  attended,
  newPlayersToRate,
  canRate,
  engineScoreToRatingStars,
  ratingStarsToEngineScore,
  receivedRatingResult,
  computePlayerRating,
  showAsRatingCandidateToViewer,
  type RatingParticipant,
} from "../rating";
import { canVoteForMvp, mvpContestKey, settleMvpContest } from "../mvp";
import { canRemoveSquadPitch, LEGACY_SQUAD_HANDLE, normalizeSquadHandle, resolveSquadLineupContext,
  projectSquadMatchDetail, squadThresholdsSatisfied,
  squadCreationFitsCapacity, squadAcceptanceFitsCapacity, matchOffAppOpponentName, rankSquadOpponentSuggestions, type SquadOpponentHistory } from "../squad";
import { resolveSquadTimeZone } from "../time";
import { fillLineupFormation, lineupChangeNotificationUserIds, lineupRosterIsStale } from "../lineup";
import { footballDisplayName } from "../player-name";
import { TIMEZONE } from "../config";
import { squadHeadToHead, squadResultRecord, type SquadResultRow } from "../squad-results";
import {
  createFixtureState,
  createReviewFixtureState,
  fixtureVenues,
  type MockPlayerFixture,
  type MockLineupNotification,
  type MockOrganizerTrailEvent,
  type MockPushToken,
  type MockRating,
  type MockSquad,
  type MockState,
  type MockCompetition,
} from "./fixtures";

export type { MockCompetition, MockLineupNotification, MockOrganizerTrailEvent, MockPushToken, MockRating, MockState } from "./fixtures";
export { createFixtureState, createReviewFixtureState, FIXTURE_ANCHOR } from "./fixtures";

/*
 * NOTE — cross-lane edit, 2026-08-13.
 *
 * `listVenues` and the `createMatch` venue lookup below were added by Claude OG on the
 * owner's explicit instruction, not by Codex, who owns this file under WORKPLAN.md §11.
 * The mobile create form could not offer the three seeded venues while `MatchApi` had
 * no way to list them and `createMatch` hardcoded acceptance to a single venue, so the
 * form would have shown three choices and rejected two.
 *
 * Codex: the corresponding `GET /api/venues` route does not exist yet, so
 * `createHttpMatchApi` will 404 on this method until you add it. `routes.venues` is
 * already reserved in the contract. Nothing else in this file was touched.
 */
export interface MatchApi {
  listMatches(): Promise<MatchSummary[]>;
  listVenues(): Promise<Venue[]>;
  createSquadVenue(squadId: string, input: CreateSquadVenueInput): Promise<Venue>;
  listSquadVenues(squadId: string): Promise<SquadVenue[]>;
  removeSquadVenue(squadId: string, venueId: string): Promise<SquadVenue[]>;
  /** C1/C2 competition endpoints, implemented by both the mock and HTTP adapters. */
  listCompetitions(): Promise<Competition[]>;
  getCompetition(competitionId: string): Promise<CompetitionDetail>;
  createCompetition(input: CreateCompetitionInput): Promise<CompetitionDetail>;
  respondCompetitionEntry(
    competitionId: string, squadId: string, input: RespondCompetitionEntryInput,
  ): Promise<CompetitionDetail>;
  scheduleCompetitionRound(
    competitionId: string, input: ScheduleCompetitionRoundInput,
  ): Promise<CompetitionDetail>;
  setCompetitionTiebreak(matchId: string, input: CompetitionTiebreakInput): Promise<CompetitionDetail>;
  checkPitchClashes(input: PitchClashInput): Promise<PitchClash[]>;
  getMatch(matchId: string, sideSquadId?: string, options?: { ratingScreen: true }): Promise<MatchDetail>;
  /**
   * CB-32. The authenticated match by the slug a shared link carries, rather than by an id
   * the link does not have.
   */
  getMatchBySlug(slug: string, sideSquadId?: string): Promise<MatchDetail>;
  getPublicMatch(slug: string): Promise<PublicMatch>;
  createMatch(input: CreateMatchInput): Promise<MatchDetail>;
  updateMatchDetails(matchId: string, input: UpdateMatchDetailsInput): Promise<MatchDetail>;
  updateMatchVenue(matchId: string, input: UpdateMatchVenueInput): Promise<MatchDetail>;
  /** Creates a pending challenge through the dedicated additive route. */
  createSquadMatch(input: CreateSquadMatchInput): Promise<MatchDetail>;
  /** Public, active, distinct squads available to the selected home squad. */
  searchSquadOpponents(homeSquadId: string, query: string): Promise<SquadSearchResult[]>;
  /** Bounded, deduplicated choices shown before an opponent search begins. */
  suggestSquadOpponents(homeSquadId: string): Promise<SquadOpponentSuggestion[]>;
  /** Likely public squads matching a name typed through the off-app path. */
  matchOffAppOpponentSuggestions(homeSquadId: string, opponentName: string): Promise<OffAppOpponentMatch[]>;
  acceptSquadMatch(matchId: string, input?: AcceptSquadMatchInput): Promise<MatchDetail>;
  declineSquadMatch(matchId: string, input?: DeclineSquadMatchInput): Promise<MatchDetail>;
  convertSquadMatch(matchId: string, input: ConvertSquadMatchInput): Promise<MatchDetail>;
  offerOrganizer(matchId: string, input: OfferOrganizerInput): Promise<MatchDetail>;
  acceptOrganizerOffer(matchId: string): Promise<MatchDetail>;
  stepDownOrganizer(matchId: string): Promise<MatchDetail>;
  setRsvp(matchId: string, input: RsvpInput): Promise<MatchDetail>;
  remindSquad(matchId: string, input?: RemindSquadInput): Promise<SquadReminderResult>;
  pingSquadMember(matchId: string, input: PingSquadMemberInput): Promise<SquadReminderResult>;
  transferHost(matchId: string, input: TransferHostInput): Promise<MatchDetail>;
  /** Generate the first deterministic two-team proposal from the locked roster. */
  generateLineup(matchId: string, input: GenerateLineupInput): Promise<MatchDetail>;
  /** Replace the complete saved lineup using optimistic concurrency. */
  saveLineup(matchId: string, input: SaveLineupInput): Promise<MatchDetail>;
  generateSideLineup(matchId: string, input: GenerateSideLineupInput): Promise<MatchDetail>;
  saveSideLineup(matchId: string, input: SaveSideLineupInput): Promise<MatchDetail>;
  updateSideSharing(matchId: string, input: UpdateSideSharingInput): Promise<MatchDetail>;
  updateAccountLineupView(input: UpdateAccountLineupViewInput): Promise<MyProfile>;
  updateMatchLineupView(matchId: string, input: UpdateMatchLineupViewInput): Promise<MatchDetail>;
  /** Files the first canonical home-side result for an accepted squad match. */
  reportMatchResult(matchId: string, input: ReportMatchResultInput): Promise<MatchDetail>;
  /** Records the actual final whistle for a live match. */
  endMatch(matchId: string): Promise<MatchDetail>;
  undoFullTime(matchId: string): Promise<MatchDetail>;
  removeFromHistory(matchId: string): Promise<MatchDetail>;
  setMatchNotPlayed(matchId: string, undo?: boolean): Promise<MatchDetail>;
  disputeMatchResult(matchId: string, input: ReviseMatchResultInput): Promise<MatchDetail>;
  withdrawMatchResultDispute(matchId: string, input: ReviseMatchResultInput): Promise<MatchDetail>;
  /** Calls off a ball. Dual-squad controllers identify the side they represent. */
  cancelMatch(matchId: string, input?: CancelMatchInput): Promise<MatchDetail>;
  /**
   * The other half of `tapInAsGuest`. A guest who taps in is pending until the host says
   * yes, and until this existed there was no shipped way for the host to say it.
   */
  approveGuest(matchId: string, playerId: string): Promise<MatchDetail>;
  /** Rejects and removes one still-pending public guest request. */
  rejectGuest(matchId: string, playerId: string): Promise<MatchDetail>;
  /**
   * A host adding somebody who is not on the app.
   *
   * **`routes.addPlayer` and `addPlayerInput` have been in the contract since before
   * anything could reach them** — the dead-contract shape this repo keeps finding. Approved
   * to build by the owner on 2026-08-16, and it is not cosmetic: the public poster creates a
   * pending request, while host-add records somebody the host can already vouch is coming and
   * therefore may count immediately.
   */
  addPlayer(matchId: string, input: AddPlayerInput): Promise<MatchDetail>;
  /**
   * The exit from `addPlayer`, and it is not optional.
   *
   * **CB-33: without this, a mis-tap is permanent.** A `host_added` row cannot be removed,
   * and cannot even be set to `out` — `setRsvp` addresses players by `userId` and theirs is
   * null. So a double submit leaves a phantom counting toward the threshold, and if it
   * crosses `minPlayers` the match locks and the squad is told the game is on for somebody
   * who does not exist. That is this product's promise inverted by the feature meant to
   * protect it, which is why the insert should not have shipped without the removal.
   */
  removePlayer(matchId: string, playerId: string): Promise<MatchDetail>;
  /**
   * Vouching that somebody was there after adjudication marked them absent — CV-35.
   *
   * The correction path for an automatic no-show. Without it the product can damage a
   * person's show rate and offer them no way to contest it, which is why the register ranks
   * this the highest-impact of the missing surfaces.
   */
  vouchForPlayer(matchId: string, playerId: string, input?: VouchAttendanceInput): Promise<MatchDetail>;
  correctVouchedArrival(matchId: string, playerId: string, input: { arrivedAt: string }): Promise<MatchDetail>;
  undoVouchForPlayer(matchId: string, playerId: string): Promise<MatchDetail>;
  /** Stores one optional peer rating during the completed-match window. */
  ratePlayer(
    matchId: string,
    playerId: string,
    input: RatePlayerInput,
  ): Promise<RatingSubmission>;
  voteForMvp(matchId: string, candidatePlayerId: string): Promise<MvpVoteSubmission>;
  clearMvpVote(matchId: string): Promise<{ cleared: true }>;
  claimRole(matchId: string, input: ClaimRoleInput): Promise<MatchDetail>;
  releaseRole(matchId: string, input: ClaimRoleInput): Promise<MatchDetail>;
  checkIn(matchId: string, input: CheckInInput): Promise<MatchDetail>;
  /** #273. The gentle answer to an arrival nudge: coming, roughly this soon. */
  sayOnMyWay(matchId: string, input: OnMyWayInput): Promise<MatchDetail>;
  tapInAsGuest(slug: string, input: GuestTapInInput): Promise<PublicMatch>;
  me(): Promise<MyProfile>;
  referral(): Promise<ReferralSummary>;
  applyReferral(input: ApplyReferralInput): Promise<ReferralSummary>;
  /**
   * CB-31. Editing your own profile — the first write this API has ever offered against a
   * person rather than a match.
   *
   * **Absent means leave it alone; `null` means clear it.** The Account screen sends what
   * changed, so a partial input must not blank the fields it omits.
   *
   * Returns the stored summary rather than nothing, for the reason `registerPushToken` does:
   * a test then asserts an outcome instead of asserting that a call was made, and the screen
   * has the server's version of what it just sent rather than its own optimistic copy.
   */
  updateProfile(input: UpdateProfileInput): Promise<MyProfile>;
  /** Gate 2: reporter identity is always the current session, never part of the input. */
  createModerationReport(input: CreateModerationReportInput): Promise<ModerationReport>;
  /** Product feedback from the Account screen. The demo keeps it in memory and never sends it. */
  submitFeedback(input: SubmitFeedbackInput): Promise<FeedbackReceipt>;
  listUserBlocks(): Promise<UserBlock[]>;
  blockUser(userId: string): Promise<UserBlock>;
  unblockUser(userId: string): Promise<void>;
  /** CV-79: unfiltered is every registered profile; a squad id narrows it to that squad. */
  listPlayers(squadId?: string): Promise<PlayerSummary[]>;
  searchPlayers(query: string): Promise<PlayerSummary[]>;
  /** CV-82. One player's card, for the profile a squadmate can open. */
  getPlayer(playerId: string): Promise<PlayerSummary>;
  registerPushToken(input: RegisterPushTokenInput): Promise<PushTokenRegistration>;

  /* ---- Squads (CB-28) ---- */

  /** The squads you belong to, which is what the Squad tab's switcher lists. */
  listMySquads(): Promise<Squad[]>;
  /**
   * Global discovery. Returns the narrower `SquadSearchResult` — never `Squad` — because
   * this answers a stranger: a name, a handle and a size, and nothing about who is in it.
   */
  searchSquads(query: string): Promise<SquadSearchResult[]>;
  /**
   * CV-135. The `n` (default 3) most popular public squads, so orientation can offer them
   * before someone creates a duplicate not knowing the real one exists. Same narrow shape as
   * `searchSquads` and the same reason.
   */
  popularSquads(limit?: number): Promise<SquadSearchResult[]>;
  createSquad(input: CreateSquadInput): Promise<Squad>;
  /** Owner-only display rename. The stable handle is immutable. */
  renameSquad(squadId: string, input: RenameSquadInput): Promise<Squad>;
  /** Owner/manager discovery and admission update. */
  updateSquadVisibility(squadId: string, input: UpdateSquadVisibilityInput): Promise<Squad>;
  /** Owner-only one-way archival; memberships and match history remain. */
  archiveSquad(squadId: string): Promise<Squad>;
  /** Immediate for public squads; private squads admit new members through invitations. */
  joinSquad(squadId: string): Promise<Squad>;
  /** CV-77. Ask somebody into a squad you are in. `inviteeId` is a user id. */
  inviteToSquad(squadId: string, inviteeId: string): Promise<void>;
  /** Pending invitations sent by a squad. Any current member may read this list. */
  listSquadPendingInvitations(squadId: string): Promise<SquadPendingInvitation[]>;
  /** Private squad roster including each member's authority. */
  listSquadMembers(squadId: string): Promise<SquadMember[]>;
  /** Owner-only manager promotion/demotion. */
  updateSquadMemberRole(squadId: string, userId: string, role: "manager" | "member"): Promise<SquadMember[]>;
  /** Owner/manager removal, subject to role hierarchy. */
  removeSquadMember(squadId: string, userId: string): Promise<SquadMember[]>;
  /** CV-77. The invitations waiting on you — never anybody else's. */
  listMyInvitations(): Promise<SquadInvitation[]>;
  /** Accepting joins the squad; declining records the no so nobody is asked on a loop. */
  respondToInvitation(invitationId: string, accept: boolean): Promise<void>;
  /**
   * Leaving, and what happened to the balls you were hosting.
   *
   * Returns the outcome rather than an acknowledgement **because there is no notification
   * path yet**. A transfer or a cancellation caused by somebody leaving must never be
   * silent, and until CB-14 lands the only way anyone learns is the screen in front of the
   * person who caused it — so the outcome has to come back for that screen to say it.
   */
  leaveSquad(squadId: string): Promise<LeaveSquadOutcome>;
  /**
   * Deleting your account — CV-57. Anonymise in place: the history rows stay and are
   * attributed to nobody, so everybody else's counts remain true.
   *
   * Returns what it did for the same reason `leaveSquad` does, and the confirmation screen
   * shows it: a transfer or a cancellation caused by somebody's private decision must not be
   * silent for the people it lands on.
   */
  deleteAccount(input?: DeleteAccountInput): Promise<DeleteAccountOutcome>;
}

export interface MockMatchApi extends MatchApi {
  /** Private test seam, never part of MatchApi/public player DTOs. */
  listReferrals(): import('./referrals').MockReferralData['rows'];
  listHistoryRemovals(): { matchId: string; userId: string; at: string }[];
  advanceTo(date: Date): void;
  /** Mock scheduler seam, mirroring the server reveal transaction. */
  revealRatings(matchId: string, options?: { onlyIfEveryoneRated: boolean }): Promise<void>;
  listLatenessAudits(matchId: string): Record<string,LatenessRatingAudit>;
  /**
   * Mock-only, and here rather than on `MatchApi` deliberately.
   *
   * `registerPushToken` writes state that no contract operation reads back, which would
   * make it unobservable — and unobservable state is the shape CB-24 was briefed to hunt.
   * The real API has no reason to expose a person's device list, so the read lives on the
   * mock-only interface beside `advanceTo` instead of being added to the contract to make
   * a test possible.
   */
  listPushTokens(): MockPushToken[];
  /** Mock-only observation seam for rating persistence and star-to-engine conversion. */
  listRatings(): MockRating[];
  /** Mock-only observation seam for lineup push recipient and event parity. */
  listLineupNotifications(): MockLineupNotification[];
  listVenueNotifications(): Array<{ matchId: string; userIds: string[]; change: VenueChange }>;
}

export class ApiClientError extends Error {
  constructor(
    public readonly code: ApiErrorCode,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

function copy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * A stored squad as its own member sees it.
 *
 * `memberCount` is derived from `memberIds` rather than stored beside it, so the two cannot
 * disagree — a stored count is the duplication CN-16 tracks, and this one would be wrong
 * every time somebody joined. `isOwner` is computed per viewer for the same reason
 * `Squad.isOwner` is viewer-relative on the wire: a client comparing ids itself is a rule
 * re-derived per surface, which is how `canApproveGuest` drifted from the server in CV-30.
 */
function toSquad(squad: MockSquad, viewerId: string): Squad {
  const viewerRole = squad.memberRoles?.[viewerId]
    ?? (squad.createdBy === viewerId ? "owner" : "member");
  return {
    id: squad.id,
    name: squad.name,
    // Was hardcoded `null` when the field was first added, which silently discarded every crest
    // on the way out: saving worked, reading did not, and the demo world looked like the save had
    // failed. Projections that stub a new field to a constant are how that happens.
    crest: squad.crest ?? null,
    handle: squad.handle,
    memberCount: squad.memberIds.length,
    isArchived: squad.archivedAt !== null,
    timezone: squad.timezone,
    isOwner: squad.createdBy === viewerId,
    viewerRole,
    visibility: squad.visibility,
  };
}

function mockSquadRole(squad: MockSquad, userId: string): "owner" | "manager" | "member" {
  return squad.memberRoles?.[userId] ?? (squad.createdBy === userId ? "owner" : "member");
}

function mockSquadMembers(
  state: MockState,
  squad: MockSquad,
  mvpAwards: ReadonlyMap<string, number> = new Map(),
): SquadMember[] {
  return squad.memberIds.flatMap((userId) => {
    const player = state.players.find((candidate) => candidate.id === userId);
    return player ? [{
      player: copy({ ...player, mvpAwards: mvpAwards.get(userId) ?? 0 }),
      role: mockSquadRole(squad, userId),
    }] : [];
  });
}

function cloneState(seed: MockState): MockState {
  return {
    referralData: seed.referralData ? copy(seed.referralData) : undefined,
    displayedBadges: { ...(seed.displayedBadges ?? {}) },
    recruitRewardEarlyExits: [...(seed.recruitRewardEarlyExits ?? [])],
    recruitingDeductions: copy(seed.recruitingDeductions ?? []),
    recruitingSeen: copy(seed.recruitingSeen ?? {}),
    ratingHistory: copy(seed.ratingHistory ?? []),
    selfCheckIns: copy(seed.selfCheckIns ?? []),
    mvpVotes: { ...(seed.mvpVotes ?? {}) },
    organizerOffers: { ...(seed.organizerOffers ?? {}) },
    resultReportedBy: { ...(seed.resultReportedBy ?? {}) },
    lineupNotifications: copy(seed.lineupNotifications ?? []),
    lineupPreferences: copy(seed.lineupPreferences ?? []),
    organizerTrailEvents: copy(seed.organizerTrailEvents ?? []),
    currentUserId: seed.currentUserId,
    now: new Date(seed.now),
    checkInGeofenceBypass: seed.checkInGeofenceBypass,
    deletedUserIds: [...seed.deletedUserIds],
    ratingsRevealedAt: { ...seed.ratingsRevealedAt },
    // Deep-cloned like every other array here, so a test that seeds an invitation cannot leak it
    // into the next test's state.
    squadInvitations: seed.squadInvitations.map((invitation) => ({
      ...invitation,
      view: { ...invitation.view, squad: { ...invitation.view.squad } },
    })),
    players: seed.players.map((player) => ({
      ...copy(player),
      history: player.history.map((outcome) => ({
        ...outcome,
        kickoffAt: new Date(outcome.kickoffAt),
        checkedInAt: outcome.checkedInAt ? new Date(outcome.checkedInAt) : null,
      })),
    })),
    matches: copy(seed.matches),
    competitions: copy(seed.competitions ?? []),
    // Copied rather than shared: `registerPushToken` mutates these in place, and a seed
    // reused across two `createMockApi` calls would otherwise carry one's registrations
    // into the other.
    pushTokens: copy(seed.pushTokens ?? []),
    ratings: copy(seed.ratings),
    ratingScreenSeen: copy(seed.ratingScreenSeen ?? []),
    // Same reason, and `squads` is deliberately **required** on `MockState` rather than
    // optional like `pushTokens` above. Optional is what would have let this line be
    // forgotten silently: every `createMockApi(seed)` would have produced a state with no
    // squads while the seed still had them, so a test would assert against an object the
    // API never touched. That is exactly the unobservable-state bug that made two of
    // CB-14's tests vacuous. Required, the compiler names the omission instead.
    squads: copy(seed.squads),
  };
}

function playerRate(player: MockPlayerFixture | undefined): number {
  return showRate(player?.history ?? []);
}

function ratingWindowIsOpen(match: MatchDetail, now: Date,
  revealedAt: Readonly<Record<string, string>>,
): boolean {
  return revealedAt[match.id] === undefined && now < mockRatingRevealAt(match);
}

const RESULT_WINDOW_MS = 72 * 60 * 60 * 1_000;
const RESULT_CHALLENGE_MS = 24 * 60 * 60 * 1_000;

function mockMatchEndsAt(match: Pick<MatchDetail, "kickoffAt" | "durationMin" | "endedAt">): Date {
  return match.endedAt
    ? new Date(match.endedAt)
    : new Date(new Date(match.kickoffAt).getTime() + match.durationMin * 60_000);
}

function mockRatingRevealAt(match: MatchDetail): Date {
  return match.ratingsRevealAt ? new Date(match.ratingsRevealAt)
    : new Date(mockMatchEndsAt(match).getTime() + RATING_WINDOW_MS);
}

/** Off-app opponent or squad-only game: the home side alone reports, and it is final at once. */
function mockHomeOnlyResult(match: MatchDetail): boolean {
  return !match.awaySquad && match.organizerId == null && match.status !== "cancelled";
}

function mockResult(match: MatchDetail, now: Date): MatchResult | null {
  if (!mockHomeOnlyResult(match) && (!match.awaySquad || match.opponentResponse?.status !== "accepted" ||
      (match.organizerId != null && match.homeSquadResponse?.status !== "accepted") ||
      match.status === "cancelled")) {
    return null;
  }
  const reportClosesAt = new Date(
    mockMatchEndsAt(match).getTime() + RESULT_WINDOW_MS,
  );
  const stored = match.result ?? null;
  const forfeitSuggestedFor: ("home" | "away")[] = [];
  const settings = match.squadMatchSettings;
  if (now >= new Date(match.kickoffAt) && settings?.awayMinPlayers != null) {
    const homeCheckedIn = match.players.filter(player =>
      player.squadId === match.squad.id && player.checkedInAt !== null).length;
    const awayCheckedIn = match.players.filter(player =>
      player.squadId === match.awaySquad?.id && player.checkedInAt !== null).length;
    if (homeCheckedIn < settings.homeMinPlayers) forfeitSuggestedFor.push("home");
    if (awayCheckedIn < settings.awayMinPlayers) forfeitSuggestedFor.push("away");
  }
  if (!stored || stored.revision === 0) {
    return {
      status: now >= reportClosesAt ? "closed_unreported" : "unreported",
      reportClosesAt: reportClosesAt.toISOString(),
      revision: 0,
      outcome: null,
      forfeitedSide: null,
      homeScore: null,
      awayScore: null,
      reportedAt: null,
      challengeClosesAt: null,
      disputeWindowOpen: false,
      forfeitSuggestedFor,
    };
  }
  const status = stored.status === "disputed"
    ? "disputed"
    : stored.challengeClosesAt !== null && now >= new Date(stored.challengeClosesAt)
      ? "final"
      : "pending";
  return {
    ...stored,
    status,
    disputeWindowOpen: status === "disputed" && stored.challengeClosesAt !== null &&
      now < new Date(stored.challengeClosesAt),
    forfeitSuggestedFor,
  };
}

function mockRatingMember(match: MatchDetail, squads: readonly MockSquad[],
  players: readonly MockPlayerFixture[], userId: string): RatingParticipant | null {
  if (match.organizerId === userId) return null;
  const profile = players.find(player => player.id === userId);
  if (!profile || profile.suspendedAt != null) return null;
  const memberSides = squads.filter(squad => squad.archivedAt === null && squad.suspendedAt == null &&
    squad.memberIds.includes(userId) && (squad.id === match.squad.id ||
      (squad.id === match.awaySquad?.id && match.opponentResponse?.status === "accepted")));
  const roster = match.players.find(player => player.userId === userId);
  const side = memberSides.find(squad => squad.id === roster?.squadId)
    ?? memberSides.find(squad => squad.id === match.squad.id) ?? memberSides[0];
  return side ? {
    userId, squadId: roster?.squadId === match.squad.id || roster?.squadId === match.awaySquad?.id
      ? roster?.squadId ?? side.id : side.id, activeSquadMember: true,
    checkedInAt: roster?.checkedInAt ?? null, attendance: roster?.attendance ?? "unknown",
  } : null;
}

function recompute(
  match: MatchDetail,
  players: MockPlayerFixture[],
  /**
   * **The squads as they are now, so a match's squad ref cannot go stale — owner-reported
   * 2026-08-26, "the icon for the squad is still not on the big card".**
   *
   * A stored `MatchDetail` carries a `squad` ref that was copied in when the match was made, and
   * the fixtures share one frozen `FIXTURE_SQUAD_REF` with `crest: null`. Nothing rewrote it, so
   * setting a crest updated the squad and every match card went on showing initials — the same
   * squad rendering two different identities on one screen.
   *
   * The server does not have this bug because a squad ref there is a join, recomputed on every
   * read. This is the mock's version of that join, and it belongs beside `players` for the same
   * reason `players` is here: both are entities a match only *refers* to, and a reference that is
   * re-derived on read cannot drift from what it points at.
   */
  squads: readonly MockSquad[],
  currentUserId: string,
  now: Date,
  /** CV-85: passed rather than closed over, so every caller states which ratings it means. */
  ratings: readonly MockRating[] = [],
  /** Mirrors `matches.ratingsRevealedAt`, keyed by match id — see the reveal note below. */
  revealedAt: Readonly<Record<string, string>> = {},
  /** Mirrors `matches.resultReportedBy`, keyed by match id. */
  reportedBy: Readonly<Record<string, string>> = {},
): MatchDetail {
  const hasAttendance = match.players.some(player => player.checkedInAt !== null || player.attendance === "present" || player.attendance === "late");
  if (!hasAttendance || match.status === "cancelled") {
    revealedAt = { ...revealedAt };
    delete (revealedAt as Record<string, string>)[match.id];
    if (match.status === "settled") match = { ...match, status: "completed" };
  }
  if ((match.durationMin === OPEN_MATCH_CAP_MIN || (!match.awaySquad && match.status !== 'completed')) &&
      !['draft', 'cancelled', 'settled'].includes(match.status) &&
      now >= new Date(match.kickoffAt)) {
    const end = mockMatchEndsAt(match);
    if (now >= end) {
      if (!match.endedAt && match.durationMin === OPEN_MATCH_CAP_MIN) {
        match.endedAt = end.toISOString();
        match.endedBy = { userId: null, displayName: "Automatic safety close", automatic: true };
        match.fullTimeUndoUntil = null;
      }
      match.status = revealedAt[match.id] ? 'settled' : 'completed';
    } else match.status = 'live';
  }
  if (match.awaySquad && match.status !== "cancelled" && match.status !== "draft") {
    const end = mockMatchEndsAt(match).getTime();
    if (now.getTime() >= end) match = { ...match, status: revealedAt[match.id] ? "settled" : "completed" };
    else if (now >= new Date(match.kickoffAt)) match = { ...match, status: "live" };
  }
  const confirmedPlayers = match.players.filter(countsAsConfirmed);
  const currentPlayer = match.players.find((player) => player.userId === currentUserId);
  const hasVerifiedCheckIn = match.players.some((player) => player.checkedInAt !== null);
  const currentPlayerAttended = currentPlayer !== undefined && (
    currentPlayer.checkedInAt !== null ||
    currentPlayer.attendance === "present" || currentPlayer.attendance === "late"
  );
  const kickoff = new Date(match.kickoffAt);
  const checkInOpens = new Date(kickoff.getTime() - 30 * 60_000);
  const checkInCloses = lineupClosesAt(
    kickoff,
    match.durationMin,
    match.endedAt ? new Date(match.endedAt) : null,
  );
  const canCheckInStatus = !["draft", "settled", "cancelled"].includes(match.status);
  const hasConfirmedRsvp = rsvpCountsAsConfirmed(currentPlayer?.rsvp);
  const rates = confirmedPlayers.map((entry) =>
    playerRate(players.find((player) => player.id === entry.userId)),
  );
  const eligibleIds = match.players.filter(lineupEligible).map((player) => player.id);
  const assignedIds = match.players
    .filter((player) => player.team !== null && player.lineupSlot !== null)
    .map((player) => player.id);
  const lineupIsStale = match.lineup.generatedAt !== null &&
    lineupRosterIsStale(eligibleIds, assignedIds);
  const ratingResultEligible =
    currentPlayer !== undefined &&
    attended(currentPlayer) &&
    (match.status === "completed" || match.status === "settled");
  const receivedRatings = ratings
    .filter((rating) => rating.matchId === match.id && rating.rateeId === currentUserId && rating.raterId !== rating.rateeId)
    .map((rating) => ({
      raterName: (() => {
        const rater = players.find((player) => player.id === rating.raterId);
        return rater ? footballDisplayName(rater) : "Player";
      })(),
      stars: engineScoreToRatingStars(rating.overall),
    }));

  // Falls back to the stored ref rather than inventing one: a match whose squad is missing from
  // state is a broken fixture, and blanking the name here would hide that behind a nameless card.
  const currentSquad = squads.find((squad) => squad.id === match.squad.id);
  const storedAwaySquad = match.awaySquad
    ? squads.find((squad) => squad.id === match.awaySquad?.id)
    : undefined;
  const awaySquadUnavailable = match.awaySquad !== null &&
    (!storedAwaySquad || storedAwaySquad.suspendedAt != null);
  const currentAwaySquad = awaySquadUnavailable ? undefined : storedAwaySquad;
  const homeSquad = currentSquad;
  const homeRole = homeSquad?.memberIds.includes(currentUserId)
    ? mockSquadRole(homeSquad, currentUserId)
    : undefined;
  const awayRole = currentAwaySquad?.memberIds.includes(currentUserId)
    ? mockSquadRole(currentAwaySquad, currentUserId)
    : undefined;
  const isOrganizer = match.organizerId === currentUserId;
  const organizer = match.organizerId === null || match.organizerId === undefined
    ? undefined
    : players.find((player) => player.id === match.organizerId);
  const organizerContactFor = (squad: MockSquad | undefined) => {
    if (!squad) return null;
    const ownerId = squad.memberIds.find((candidateId) =>
      mockSquadRole(squad, candidateId) === "owner");
    const managerId = squad.memberIds.find((candidateId) =>
      mockSquadRole(squad, candidateId) === "manager");
    const contact = players.find((player) => player.id === (ownerId ?? managerId));
    return contact ? { displayName: footballDisplayName(contact) } : null;
  };
  const organizerSquadContacts = isOrganizer && currentAwaySquad
    ? {
        home: organizerContactFor(homeSquad),
        away: organizerContactFor(currentAwaySquad),
      }
    : null;
  const organizerCheckInCounts = isOrganizer && currentAwaySquad
    ? {
        home: match.players.filter((player) =>
          (player.squadId ?? match.squad.id) === match.squad.id && player.checkedInAt !== null).length,
        away: match.players.filter((player) =>
          player.squadId === currentAwaySquad.id && player.checkedInAt !== null).length,
      }
    : null;
  const controlsHome = !isOrganizer && (
    (match.organizerId == null && match.hostId === currentUserId) ||
    homeRole === "owner" || homeRole === "manager"
  );
  const controlsAway = !isOrganizer && (awayRole === "owner" || awayRole === "manager");
  const organizerUserId = match.organizerId ?? null;
  const resultAuthority = { organizerUserId, resultReportedBy: reportedBy[match.id] ?? null };
  const responseStatus = match.opponentResponse?.status ?? null;
  const homeResponseStatus = match.homeSquadResponse?.status ?? null;
  const bothAccepted = match.organizerId == null
    ? responseStatus === "accepted"
    : responseStatus === "accepted" && homeResponseStatus === "accepted";
  const canManageRoster = match.organizerId == null
    ? controlsHome || (responseStatus === "accepted" && controlsAway)
    : bothAccepted && (controlsHome || controlsAway);
  const result = mockResult(match, now);
  const controlsDisputeOwner = result?.disputedBySide === "home"
    ? controlsHome
    : result?.disputedBySide === "away"
      ? controlsAway
      : false;
  const maySeeContestedResult = match.hostId === currentUserId ||
    Boolean(homeSquad?.archivedAt === null && homeSquad.suspendedAt == null &&
      homeSquad.memberIds.includes(currentUserId)) ||
    Boolean(responseStatus === "accepted" && currentAwaySquad?.archivedAt === null &&
      currentAwaySquad.suspendedAt == null && currentAwaySquad.memberIds.includes(currentUserId));
  const visibleResult = result?.status === "final" || maySeeContestedResult ? result : null;
  const homeOnlyResult = mockHomeOnlyResult(match);
  const homeSideActive = currentSquad !== undefined && currentSquad.archivedAt === null && currentSquad.suspendedAt == null;
  const activeResultSides = homeOnlyResult ? homeSideActive :
    homeSideActive && storedAwaySquad !== undefined && storedAwaySquad.archivedAt === null && storedAwaySquad.suspendedAt == null;
  const resultSidesReady = homeOnlyResult || bothAccepted;
  const reportWindowOpen = result !== null && now < new Date(result.reportClosesAt);
  const challengeWindowOpen = result?.challengeClosesAt !== null && result?.challengeClosesAt !== undefined &&
    now < new Date(result.challengeClosesAt);

  return {
    ...match,
    organizerName: organizer ? footballDisplayName(organizer) : null,
    organizerSquadContacts,
    organizerCheckInCounts,
    result: visibleResult,
    squad: currentSquad
      ? {
        id: currentSquad.id,
        name: currentSquad.name,
        timezone: currentSquad.timezone,
        crest: currentSquad.crest ?? null,
      }
      : match.squad,
    awaySquad: currentAwaySquad
      ? {
        id: currentAwaySquad.id,
        name: currentAwaySquad.name,
        timezone: currentAwaySquad.timezone,
        crest: currentAwaySquad.crest ?? null,
      }
      : null,
    opponentResponse: match.opponentResponse ?? null,
    organizerId: match.organizerId ?? null,
    homeSquadResponse: match.homeSquadResponse ?? null,
    players: match.players.map((player) => {
      const profile = players.find((candidate) => candidate.id === player.userId);
      /**
       * **CV-165b removed the mask here, mirroring `toMatchPlayer` — as CV-156 mirrored it in.**
       * The rule that the demo must hide identities exactly the way production does has not
       * changed; production stopped hiding them, so this stops too. A mock that kept masking would
       * be the same divergence CV-156 existed to close, pointing the other way.
       */
      return {
        ...player,
        squadId: player.squadId ?? null,
        firstCommittedAt: player.firstCommittedAt ?? null,
        arrangedArrivalAt: player.arrangedArrivalAt ?? null,
        addedAfterFullTimeAt: player.addedAfterFullTimeAt ?? null,
        // #273: the server always projects these, null until someone answers "On my way".
        onMyWayAt: player.onMyWayAt ?? null,
        onMyWayEtaMin: player.onMyWayEtaMin ?? null,
        commitment: arrivalCommitment(player, match.kickoffAt),
        arrivalExcused: player.addedAfterFullTimeAt != null,
        canVouchAttendance:
          (match.status === "completed" || match.status === "live") &&
          (player.attendance === "no_show" || (player.attendance === "unknown" &&
            (player.rsvp === "in" || player.rsvp === "conditional") && player.isVerified)) &&
          player.userId !== currentUserId &&
          ((canManageRoster && ((player.squadId ?? match.squad.id) === match.squad.id ? controlsHome : controlsAway)) ||
            ((player.squadId ?? match.squad.id) === (currentPlayer?.squadId ?? match.squad.id) && currentPlayer?.checkedInAt != null)),
        canCorrectVouchAttendance: (match.status === 'live' || match.status === 'completed') && player.attendanceVouchedBy != null
          && canManageRoster && (!match.awaySquad || ((player.squadId ?? match.squad.id) === match.squad.id ? controlsHome : controlsAway)),
        canUndoAttendanceVouch:
          match.status === "completed" &&
          (player.attendance === "present" || player.attendance === "late") &&
          player.attendanceVouchedBy !== null && player.attendanceVouchedBy !== undefined &&
          (match.hostId === currentUserId || player.attendanceVouchedBy.userId === currentUserId),
        attendanceVouchedBy: player.attendance === "present" || player.attendance === "late"
          ? player.attendanceVouchedBy ?? null
          : null,
        displayName: profile ? footballDisplayName(profile) : player.displayName,
        rating: profile?.rating ?? null,
        jerseyNo: profile ? profile.jerseyNo : (player.jerseyNo ?? null),
        preferredPositions: profile ? profile.positions : (player.preferredPositions ?? []),
      };
    }),
    roles: match.roles.map((role) => {
      const profile = players.find((candidate) => candidate.id === role.claimedBy?.id);
      return profile && role.claimedBy
        ? { ...role, claimedBy: { ...role.claimedBy, displayName: footballDisplayName(profile) } }
        : role;
    }),
    lineup: { ...match.lineup, isStale: lineupIsStale,
      afterFullTimeEdit: match.lineup.afterFullTimeEdit ?? null,
      controllerEditingClosesAt: controllerLineupClosesAt({ ...match,
        kickoffAt: new Date(match.kickoffAt), endedAt: match.endedAt ? new Date(match.endedAt) : null,
        ratingsRevealAt: mockRatingRevealAt(match),
        ratingsRevealedAt: revealedAt[match.id] ? new Date(revealedAt[match.id]!) : null,
      })?.toISOString() ?? null,
    },
    ratingsRevealAt: mockRatingRevealAt(match).toISOString(),
    ratingsRevealedAt: revealedAt[match.id] ?? null,
    recapRatings: recapRatingsForMatch({ ...match, players: match.players.filter(player => player.userId === currentUserId ||
      players.find(profile => profile.id === player.userId)?.showDayRating !== false), ratingsRevealedAt: revealedAt[match.id] ?? null },
      ratings.filter(rating => rating.matchId === match.id).map(rating => ({
        raterId: rating.raterId, rateeId: rating.rateeId, stars: engineScoreToRatingStars(rating.overall),
      })), undefined, now),
    attendanceUnrecorded: (match.status === "completed" || match.status === "settled") && !hasAttendance,
    ratingReceived: receivedRatingResult({
      eligible: ratingResultEligible,
      /**
       * **CV-154. Mirrors `matches.ratingsRevealedAt !== null`, which is what the server asks.**
       *
       * This was `match.status === "settled"`, and the two are not the same question. Reveal is a
       * timestamp the server sets on its own schedule; status is where the match is in its
       * lifecycle. Tying them together made the revealed state **unreachable in the demo** — no
       * home list renders a settled match — while production revealed on `completed` matches that
       * Recent shows for 48 hours. The screen was fine; the mock was answering a different
       * question.
       */
      revealed: revealedAt[match.id] !== undefined,
      ratings: receivedRatings,
    }),
    counts: {
      confirmed: confirmedPlayers.length,
      comingLater: match.players.filter(comingLater).length,
      guestsPending: match.players.filter(
        (player) => player.source === "web_guest" && !player.isVerified,
      ).length,
      expectedTurnout: rates.length === 0 ? null : expectedTurnout(rates),
      checkedIn: match.players.filter((player) => player.checkedInAt !== null).length,
      // #279 fix 1, mirroring the server: counted over the list this projection exposes as
      // `players` (here a one-to-one map of `match.players`), so a summary agrees with its detail.
      attended: match.players.filter((player) => player.checkedInAt !== null
        || player.attendance === "present" || player.attendance === "late").length,
    },
    viewer: {
      ...match.viewer,
      canManageMatch: isOrganizer || (match.organizerId == null &&
        (controlsHome || (responseStatus === "accepted" && controlsAway))),
      canCancelMatch: (isOrganizer || (match.organizerId == null &&
        (controlsHome || (responseStatus === "accepted" && controlsAway)))) &&
        !["draft", "cancelled", "completed", "settled"].includes(match.status) && !match.endedAt &&
        now < new Date(match.kickoffAt),
      canEndMatch: (isOrganizer || (match.organizerId == null &&
        (controlsHome || (responseStatus === "accepted" && controlsAway)))) &&
        match.status === "live" && !match.endedAt,
      canManageGuests: canManageRoster,
      canUndoFullTime: (isOrganizer || (match.organizerId == null &&
        (controlsHome || (responseStatus === "accepted" && controlsAway)))) &&
        match.status !== "cancelled" && !!match.endedAt && match.endedBy?.automatic === false &&
        revealedAt[match.id] === undefined && !!match.fullTimeUndoUntil &&
        now >= new Date(match.endedAt) && now < new Date(match.fullTimeUndoUntil),
      canMarkNotPlayed: (isOrganizer || (match.organizerId == null &&
        (controlsHome || (responseStatus === "accepted" && controlsAway)))) &&
        !["draft", "cancelled"].includes(match.status) && now >= new Date(match.kickoffAt),
      canUndoNotPlayed: (isOrganizer || (match.organizerId == null &&
        (controlsHome || (responseStatus === "accepted" && controlsAway)))) && !!match.notPlayedAt &&
        now.getTime() < Date.parse(match.notPlayedAt) + NOT_PLAYED_UNDO_MS,
      isOrganizer,
      canOfferOrganizer: match.organizerId == null && match.awaySquad != null &&
        match.status !== "cancelled" && activeResultSides &&
        (match.result?.revision ?? 0) === 0 && (homeRole === "owner" || homeRole === "manager"),
      canAcceptOrganizerOffer: false,
      canStepDownOrganizer: isOrganizer && match.status !== "cancelled" &&
        activeResultSides && (match.result?.revision ?? 0) === 0,
      canRespondForHomeSquad:
        match.organizerId != null && homeResponseStatus === "pending" &&
        match.status !== "cancelled" && kickoff > now && controlsHome,
      canRespondForAwaySquad:
        responseStatus === "pending" && match.status !== "cancelled" && kickoff > now && controlsAway,
      canConvertToInSquad:
        match.organizerId == null &&
        (responseStatus === "pending" || responseStatus === "declined") &&
        match.status !== "cancelled" && kickoff > now &&
        match.lockedAt === null && controlsHome,
      canReportResult:
        canReportMatchResult(resultAuthority, currentUserId, { controlsHome }) &&
        resultSidesReady && match.status !== "cancelled" &&
        activeResultSides && result?.revision === 0 &&
        now >= mockMatchEndsAt(match) &&
        now < new Date(mockMatchEndsAt(match).getTime() + RESULT_WINDOW_MS),
      canCorrectResult:
        canReportMatchResult(resultAuthority, currentUserId, { controlsHome }) &&
        resultSidesReady && match.status !== "cancelled" &&
        activeResultSides && (result?.revision ?? 0) > 0 && reportWindowOpen,
      canDisputeResult:
        canChallengeMatchResult(resultAuthority, { controlsHome, controlsAway }) &&
        bothAccepted && match.status !== "cancelled" &&
        activeResultSides && (result?.revision ?? 0) > 0 && result?.status === "pending" && challengeWindowOpen,
      canWithdrawResultDispute:
        controlsDisputeOwner &&
        bothAccepted && match.status !== "cancelled" &&
        activeResultSides && result?.status === "disputed" && challengeWindowOpen,
      canEditLineup: canManageRoster,
      isHost: match.hostId === currentUserId,
      rsvp: currentPlayer?.rsvp ?? null,
      isOnBench: Boolean(currentPlayer && comingLater(currentPlayer) && currentPlayer.lineupSlot === null) || (match.lineup.generatedAt !== null &&
        currentPlayer !== undefined && lineupEligible(currentPlayer) &&
        currentPlayer.team === null && currentPlayer.lineupSlot === null),
      canCheckIn:
        canCheckInStatus &&
        hasConfirmedRsvp &&
        currentPlayer?.checkedInAt === null &&
        now >= checkInOpens &&
        now < checkInCloses,
      hasCheckedIn: currentPlayer?.checkedInAt !== null && currentPlayer !== undefined,
      // The record, not the intent — mirrors `matchPlayers.attendance` on the server.
      attendance: currentPlayer?.attendance ?? "unknown",
      /**
       * CV-85. Stars rather than the stored score, matching the contract: the mock keeps ratings
       * in engine units as the server does, so the conversion belongs on this side of the seam.
       */
      ratingsGiven: ratings
        .filter((rating) => rating.matchId === match.id && rating.raterId === currentUserId && rating.raterId !== rating.rateeId)
        .flatMap((rating) => {
          const row = match.players.find((player) => player.userId === rating.rateeId);
          return row ? [{ playerId: row.id, stars: engineScoreToRatingStars(rating.overall) }] : [];
        }),
      // Match the HTTP service: once this viewer has rated at least one teammate, Home must stop
      // presenting the match as untouched. Keeping the fixture's seeded `false` here made the
      // newly reachable demo route loop back into the same prompt after a successful rating.
      hasRatedTeammates: ratings.some(
        (rating) => rating.matchId === match.id && rating.raterId === currentUserId && rating.raterId !== rating.rateeId,
      ),
      ratingsReceivedCount: revealedAt[match.id] === undefined && match.status === "completed" &&
        ratingWindowIsOpen(match, now, revealedAt) && currentPlayer !== undefined && attended(currentPlayer)
        ? new Set(ratings.filter((rating) => rating.matchId === match.id &&
            rating.rateeId === currentUserId && rating.raterId !== rating.rateeId).map((rating) => rating.raterId)).size : null,
      canRate:
        revealedAt[match.id] === undefined &&
        match.status === "completed" &&
        ratingWindowIsOpen(match, now, revealedAt) &&
        mockRatingMember(match, squads, players, currentUserId) !== null,
    },
  };
}

function summary(match: MatchDetail): MatchSummary {
  // Explicit like the HTTP server: a destructuring rest would silently start returning the
  // next detail-only field added to MatchDetail because TypeScript does not strip properties.
  return {
    endedBy: match.endedBy ?? null,
    fullTimeUndoUntil: match.fullTimeUndoUntil ?? null,
    ratingsRevealAt: mockRatingRevealAt(match).toISOString(),
    ratingsRevealedAt: match.ratingsRevealedAt ?? null,
    notPlayedAt: match.notPlayedAt ?? null,
    attendanceUnrecorded: match.attendanceUnrecorded ?? false,
    title: match.title ?? null,
    result: match.result ?? null,
    latestVenueChange: match.latestVenueChange ?? null,
    resultTeamColours: !match.awaySquad && !match.opponentName && match.result?.status === "final"
      ? match.lineup.teamColours : null,
    id: match.id,
    slug: match.slug,
    status: match.status,
    squad: match.squad,
    opponentName: match.opponentName ?? null,
    awaySquad: match.awaySquad ?? null,
    opponentResponse: match.opponentResponse ?? null,
    squadMatchSettings: match.squadMatchSettings ?? null,
    invitationState: match.invitationState ?? null,
    hostId: match.hostId,
    venue: match.venue,
    kickoffAt: match.kickoffAt,
    durationMin: match.durationMin,
    endedAt: match.endedAt ?? null,
    minPlayers: match.minPlayers,
    maxPlayers: match.maxPlayers,
    lockedAt: match.lockedAt,
    teamMode: match.teamMode,
    notes: match.notes,
    counts: match.counts,
    viewer: match.viewer,
  };
}

function mockMaySeeIdentity(
  state: MockState,
  profile: MockPlayerFixture | undefined,
  viewerId: string | null,
): boolean {
  return !profile || profile.visibility === "public" || profile.id === viewerId ||
    state.squads.some((squad) => squad.archivedAt === null && viewerId !== null &&
      squad.memberIds.includes(viewerId) && squad.memberIds.includes(profile.id));
}

function publicMatch(match: MatchDetail, state: MockState, viewerId: string | null): PublicMatch {
  const ratingsCloseAt = mockRatingRevealAt(match);
  const finished = match.status === "completed" || match.status === "settled";
  const closesAt = lineupClosesAt(new Date(match.kickoffAt), match.durationMin,
    match.endedAt ? new Date(match.endedAt) : null);
  const played = finished ? match.players.filter(player =>
    player.attendance === "present" || player.attendance === "late" ||
    (player.attendance === "unknown" && player.checkedInAt !== null &&
      new Date(player.checkedInAt) <= state.now && new Date(player.checkedInAt) < closesAt),
  ) : [];
  const rosterKind = played.length > 0 ? "played" as const : "confirmed" as const;
  const publicPlayers = finished
    ? rosterKind === "played" ? played
      : match.players.filter(player => countsAsConfirmed(player) && player.attendance !== "no_show")
    : match.players.filter(player => rsvpCountsAsConfirmed(player.rsvp));
  const result = match.result?.status === "final" &&
      (match.result.outcome !== null || match.result.forfeitedSide === "both")
    ? {
        status: "final" as const,
        homeName: match.squad.name,
        awayName: match.awaySquad?.name ?? match.opponentName ?? null,
        outcome: match.result.outcome,
        forfeitedSide: match.result.forfeitedSide,
        homeScore: match.result.homeScore,
        awayScore: match.result.awayScore,
      }
    : null;
  return {
    rosterKind,
    ratingsOpenUntil: match.status === "completed" && state.ratingsRevealedAt[match.id] === undefined && state.now < ratingsCloseAt
      ? ratingsCloseAt.toISOString() : null,
    result,
    slug: match.slug,
    status: match.status,
    venueName: match.venue.name,
    venueArea: match.venue.area,
    kickoffAt: match.kickoffAt,
    timezone: match.squad.timezone,
    minPlayers: match.minPlayers,
    counts: finished ? {
      confirmed: publicPlayers.length,
      checkedIn: publicPlayers.filter(player => player.checkedInAt !== null).length,
      guestsPending: 0,
      expectedTurnout: null,
    } : match.counts,
    guestSquadChoices: match.awaySquad === null || match.awaySquad === undefined
      ? []
      : match.opponentResponse?.status === "accepted"
        ? [
          { id: match.squad.id, name: match.squad.name },
          { id: match.awaySquad.id, name: match.awaySquad.name },
        ]
        : match.opponentResponse?.status === "pending"
          ? [{ id: match.squad.id, name: match.squad.name }]
          : [],
    players: publicPlayers.map((player) => {
      const profile = player.userId
        ? state.players.find((candidate) => candidate.id === player.userId)
        : undefined;
      const maySeeIdentity = mockMaySeeIdentity(state, profile, viewerId);
      return {
        displayName: maySeeIdentity
          ? player.displayName
          : profile?.displayName.trim().split(/\s+/)[0] || "Player",
        avatarUrl: player.avatarUrl,
        badge: player.badge,
        isVerified: player.isVerified,
        jerseyNo: player.jerseyNo ?? null,
        preferredPosition: match.squadMatchSettings && (
          player.squadId === match.squad.id ? !match.squadMatchSettings.homeSharesLineup
            : player.squadId === match.awaySquad?.id ? !match.squadMatchSettings.awaySharesLineup : true
        ) ? null : player.preferredPositions?.[0] ?? null,
        snapHandle: profile && maySeeIdentity ? profile.snapHandle : null,
        socialPlatform: profile?.socialPlatform ?? "snapchat",
      };
    }),
    roles: match.roles.map((matchRole) => {
      const profile = matchRole.claimedBy
        ? state.players.find((candidate) => candidate.id === matchRole.claimedBy?.id)
        : undefined;
      return {
        kind: matchRole.kind,
        isRequired: matchRole.isRequired,
        claimedByName: !matchRole.claimedBy
          ? null
          : mockMaySeeIdentity(state, profile, viewerId)
            ? matchRole.claimedBy.displayName
            : profile?.displayName.trim().split(/\s+/)[0] || "Player",
      };
    }),
  };
}

function distanceMetres(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const radians = Math.PI / 180;
  const latDelta = (lat2 - lat1) * radians;
  const lngDelta = (lng2 - lng1) * radians;
  const value =
    Math.sin(latDelta / 2) ** 2 +
    Math.cos(lat1 * radians) * Math.cos(lat2 * radians) * Math.sin(lngDelta / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

type MockApiOptions = {
  /** Seed squad pitch ownership for offline previews and server parity scenarios. */
  squadVenues?: readonly { venue: Venue; addedBy: string | null }[];
  /** Existing rows may carry an old name; reads resolve identity from the live player fixture. */
  userBlocks?: readonly UserBlock[];
  /** User ids that blocked the viewer; separate because that direction is intentionally hidden. */
  blockedByUserIds?: readonly string[];
};

export function createMockApi(
  seed: MockState = createFixtureState(),
  options: MockApiOptions = {},
): MockMatchApi {
  const moderationReports: ModerationReport[] = [];
  const blockedUsers: Array<Omit<UserBlock, 'displayName'>> = (options.userBlocks ?? []).map((block) => ({
    blockedUserId: block.blockedUserId,
    createdAt: block.createdAt,
  }));
  const blockedByUsers = new Set(options.blockedByUserIds ?? []);
  const state = cloneState(seed);
  const referralApi = mockReferralApi(state);
  const venueNotifications: Array<{ matchId: string; userIds: string[]; change: VenueChange }> = [];
  const fullTimeRestored = new Set<string>();
  const latenessAudits = new Map<string,Record<string,LatenessRatingAudit>>();
  const historyRemovals: { matchId: string; userId: string; at: string }[] = [];
  const notPlayedSnapshots = new Map<string, { match: MatchDetail; revealedAt?: string; markedAt: string;
    histories: { userId: string; outcomes: MockPlayerFixture["history"] }[] }>();
  const notPlayedRestored = new Set<string>();
  function refreshNotPlayedProfile(player: MockPlayerFixture, countDelta: number) {
    player.matchesPlayed = Math.max(0, player.matchesPlayed + countDelta);
    player.showRate = player.history.length ? showRate(player.history) : null;
    player.punctualityMinutes = punctualityMinutes(player.history);
    player.isProvisional = player.matchesPlayed < PROVISIONAL_MATCHES;
    player.badge = reliabilityBadge(player.showRate ?? 0.8, player.matchesPlayed);
  }
  function refreshNotPlayedRatings(matchId: string) {
    const affected = new Set(state.ratings.filter(rating => rating.matchId === matchId).map(rating => rating.rateeId));
    for (const userId of affected) {
      const player = state.players.find(candidate => candidate.id === userId);
      if (!player) continue;
      const history = state.matches.filter(match => match.status !== "cancelled" && state.ratingsRevealedAt[match.id])
        .sort((a, b) => mockMatchEndsAt(a).getTime() - mockMatchEndsAt(b).getTime() || a.id.localeCompare(b.id))
        .flatMap(match => {
          const received = state.ratings.filter(rating => rating.matchId === match.id && rating.rateeId === userId && rating.raterId !== rating.rateeId);
          // A recorded reveal's audit overrides this below; only a pre-#328 reveal keeps its plain mean.
          return received.length ? [{ matchId: match.id, score: matchRatingMean(received.map(rating => rating.overall), LEGACY_DAY_RATING_AVERAGING, 'engine'),
            raterCount: received.length,
            ...(latenessAudits.get(match.id)?.[userId] ? {score:latenessAudits.get(match.id)![userId]!.adjustedEngineScore,raterCount:latenessAudits.get(match.id)![userId]!.raterCount} : {}) }] : [];
        });
      player.rating = computePlayerRating(history);
      const current = history.find(row => row.matchId === matchId);
      state.ratingHistory ??= [];
      if (!current) state.ratingHistory = state.ratingHistory.filter(row => row.userId !== userId || row.matchId !== matchId);
      else if (!state.ratingHistory.some(row => row.userId === userId && row.matchId === matchId)) {
        state.ratingHistory.push({ userId, matchId, matchScore: current.score,
          before: computePlayerRating(history.filter(row => row.matchId !== matchId)) });
      }
    }
  }
  const lineupRosterSnapshots = new Map<string, string[]>();
  const lineupBenchSnapshots = new Map<string, string[]>();
  const manualLineupTeams = new Map<string, Set<"a"|"b">>();
  for (const match of state.matches) {
    // A few discovery-only fixtures intentionally carry only match identity and squad ownership.
    // They never enter a lineup path, so snapshot initialization must leave them alone.
    if (match.lineup?.generatedAt != null) {
      manualLineupTeams.set(match.id, new Set((["a","b"] as const).filter(team =>
        match.lineup.sideSources ? (team=== "a" ? match.lineup.sideSources.home : match.lineup.sideSources.away) === "manual" : !match.lineup.generated)));
      lineupBenchSnapshots.set(match.id, (match.players ?? []).filter(player => lineupEligible(player)
        && player.lineupSlot === null && (countsAsConfirmed(player)
          || manualLineupTeams.get(match.id)?.has(player.squadId === match.awaySquad?.id ? 'b' : 'a')))
        .map(player => player.id));
      lineupRosterSnapshots.set(match.id, automaticLineupPlayers(match).map(player => player.id).sort());
    }
  }
  const venueCatalogue: Venue[] = [...fixtureVenues.filter(venue => !(options.squadVenues ?? []).some(row => row.venue.id === venue.id)).map((venue) => ({ ...venue })),
    ...(options.squadVenues ?? []).map(row => copy(row.venue))];
  const venueAdders = new Map((options.squadVenues ?? []).map(row => [row.venue.id, row.addedBy]));
  const inactiveVenueIds = new Set<string>();
  function pitchMember(squadId: string) {
    const squad = state.squads.find(candidate => candidate.id === squadId);
    if (!squad || squad.suspendedAt != null) throw new ApiClientError('squad_not_found', 'Squad not found');
    if (squad.archivedAt !== null) throw new ApiClientError('squad_archived', 'This squad has been archived');
    if (!squad.memberIds.includes(state.currentUserId)) throw new ApiClientError('not_a_squad_member', 'Join this squad to manage its pitches');
    return squad;
  }
  function activeVenues(): Venue[] {
    const memberSquads = state.squads.filter(squad => squad.archivedAt === null && squad.suspendedAt == null
      && squad.memberIds.includes(state.currentUserId));
    const ids = new Set(memberSquads.map(squad => squad.id)), zones = new Set(memberSquads.map(squad => squad.timezone));
    return venueCatalogue.filter(venue => !inactiveVenueIds.has(venue.id) && (venue.squadId != null
      ? ids.has(venue.squadId) : memberSquads.length === 0 || (recommendedVenueTimezones.get(venue.id) ?? null) === null
        || zones.has(recommendedVenueTimezones.get(venue.id)!)))
      .sort((left, right) => Number(left.squadId != null) - Number(right.squadId != null) || left.name.localeCompare(right.name));
  }
  function squadPitchList(squadId: string): SquadVenue[] {
    const squad = pitchMember(squadId);
    return venueCatalogue.filter(venue => venue.squadId === squadId && !inactiveVenueIds.has(venue.id))
      .sort((a, b) => a.name.localeCompare(b.name)).map(venue => {
        const addedBy = venueAdders.get(venue.id) ?? null;
        const person = state.players.find(player => player.id === addedBy);
        return { ...copy(venue), addedByDisplayName: person ? footballDisplayName(person) : null,
          canRemove: canRemoveSquadPitch(state.currentUserId, mockSquadRole(squad, state.currentUserId), squad.createdBy, addedBy) };
      });
  }
  const recommendedVenueTimezones = new Map(
    fixtureVenues.map((venue) => [venue.id, TIMEZONE] as const),
  );
  const competitions = state.competitions ??= [];
  const organizerOffers = state.organizerOffers ??= {};
  const organizerSettings = new Map<string, {
    home?: { minPlayers: number; sharesLineup: boolean };
    away?: { minPlayers: number; sharesLineup: boolean };
  }>();
  let idCounter = 0;

  /** Mock equivalent of the server's materialized award aggregation on profile/squad reads. */
  function mvpAwardCounts(): Map<string, number> {
    const counts = new Map<string, number>();
    for (const match of state.matches) {
      if (state.ratingsRevealedAt[match.id] === undefined) continue;
      const awaySquadId = match.opponentResponse?.status === "accepted"
        ? match.awaySquad?.id ?? null
        : null;
      const context = { homeSquadId: match.squad.id, awaySquadId };
      const playerById = new Map(match.players.map((player) => [player.id, player]));
      const voterByUserId = new Map(match.players.flatMap((player) =>
        player.userId ? [[player.userId, player] as const] : []));
      const ballotsByContest = new Map<string, { candidatePlayerId: string }[]>();
      for (const [key, candidatePlayerId] of Object.entries(state.mvpVotes ?? {})) {
        if (!key.startsWith(`${match.id}:`)) continue;
        const voter = voterByUserId.get(key.slice(match.id.length + 1));
        const candidate = playerById.get(candidatePlayerId);
        if (!voter || !candidate) continue;
        const contest = mvpContestKey(voter, context);
        if (contest === null || contest !== mvpContestKey(candidate, context)) continue;
        const ballots = ballotsByContest.get(contest) ?? [];
        ballots.push({ candidatePlayerId });
        ballotsByContest.set(contest, ballots);
      }
      for (const ballots of ballotsByContest.values()) {
        const outcome = settleMvpContest(ballots);
        if (outcome.status !== "awarded") continue;
        for (const playerId of outcome.winnerPlayerIds) {
          const userId = playerById.get(playerId)?.userId;
          if (userId) counts.set(userId, (counts.get(userId) ?? 0) + 1);
        }
      }
    }
    return counts;
  }

  function withMvpAwards(player: MockPlayerFixture): MockPlayerFixture {
    const rewards = recruitingFor(player);
    return { ...player, rating: player.rating == null ? null : Math.floor(rewards.rating),
      displayedBadge: rewards.displayedBadge, mvpAwards: mvpAwardCounts().get(player.id) ?? 0 };
  }

  function recruitingFor(player: MockPlayerFixture) {
    const qualified = (state.referralData?.rows ?? []).filter(row => row.referrerUserId === player.id && row.qualifiedAt
      && recruitRewardEligible({ qualifiedAt: row.qualifiedAt, now: state.now,
        suspended: state.players.find(p => p.id === row.referredUserId)?.suspendedAt != null,
        hasAccount: hasActiveProfileAccount(row.referredUserId),
        hasSquad: state.squads.some(squad => squad.memberIds.includes(row.referredUserId)),
        earlyExit: state.recruitRewardEarlyExits?.includes(row.referredUserId) }))
      .sort((a, b) => a.qualifiedAt!.localeCompare(b.qualifiedAt!));
    const evidence = { ...player, qualifiedCount: qualified.length,
      recruiterEarnedAt: qualified[RECRUITER_BADGE_THRESHOLD - 1]?.qualifiedAt ?? null };
    const history = state.matches.filter(match => match.status !== 'cancelled' && state.ratingsRevealedAt[match.id])
      .sort((a, b) => mockMatchEndsAt(a).getTime() - mockMatchEndsAt(b).getTime() || a.id.localeCompare(b.id))
      .flatMap(match => {
        const audit = latenessAudits.get(match.id)?.[player.id];
        const received = state.ratings.filter(rating => rating.matchId === match.id && rating.rateeId === player.id && rating.raterId !== player.id);
        return !received.length ? [] : [{ matchId: match.id, raterCount: received.length,
          score: audit?.adjustedEngineScore ?? matchRatingMean(received.map(r => r.overall), LEGACY_DAY_RATING_AVERAGING, 'engine'),
          ...(audit ? { rawEngineScore: audit.rawEngineScore } : {}) }];
      });
    const credit = recruitingCredit(history, qualified.length, player.rating ?? undefined);
    const deduction = state.recruitingDeductions?.filter(row => row.userId === player.id && credit.restoredByMatch[row.matchId] !== undefined).at(-1);
    return { ...credit, code: state.referralData?.codes[player.id] ?? null,
      latestDeductionId: deduction?.id ?? null,
      unseenLateness: Boolean(deduction && !state.recruitingSeen?.[player.id]?.includes(deduction.id)),
      qualifiedCount: qualified.length, earnedBadges: earnedPlayerBadges(evidence),
      displayedBadge: displayedPlayerBadge(evidence, state.displayedBadges?.[player.id]) };
  }

  function recordRecruitRewardExit(userId: string) {
    const row = state.referralData?.rows.find(row => row.referredUserId === userId);
    if (!row?.qualifiedAt) return;
    const age = state.now.getTime() - Date.parse(row.qualifiedAt);
    const hasAccount = state.players.some(player => player.id === userId) && !state.deletedUserIds.includes(userId);
    if (age >= 0 && age < RECRUIT_CLAWBACK_MS && (!hasAccount ||
      !state.squads.some(squad => squad.memberIds.includes(userId)))) {
      const exits = state.recruitRewardEarlyExits ??= [];
      if (!exits.includes(userId)) exits.push(userId);
    }
  }

  /**
   * **A competition fixture as a real match the demo can open.** The server creates every competition
   * fixture as an organiser match; the demo kept most of them only inside the competition row, so
   * "Open match" on Campus Cup and league rows answered "Match not found" (owner's device pass,
   * 2026-09-27 — and App Review uses the demo). Squads that exist only as competition entrants (the
   * review cup's West End FC and friends) are drawn from their entry; `lazyCompetitionMatchIds` lets
   * those matches open although no full demo squad exists for them.
   */
  const lazyCompetitionMatchIds = new Set<string>();
  const openedCompetitionMatches = new Map<string, MatchDetail>();
  const squadReminderSentAt = new Map<string, Date>();
  const playerPingSentAt = new Map<string, Date>();
  function competitionMatch(
    fixture: {
      matchId: string; slug: string; homeSquadId: string; awaySquadId: string;
      kickoffAt: string; venue: Venue; result: MatchDetail["result"];
    },
    row: MockCompetition,
  ): MatchDetail {
    const side = (squadId: string) => {
      const squad = state.squads.find(candidate => candidate.id === squadId);
      const entry = row.competition.entries.find(candidate => candidate.squadId === squadId);
      return {
        id: squadId,
        name: squad?.name ?? entry?.squadName ?? "Squad",
        timezone: squad?.timezone ?? state.squads[0]?.timezone ?? "America/Detroit",
        crest: squad?.crest ?? entry?.crest ?? null,
      };
    };
    const acceptedAt = state.now.toISOString();
    organizerSettings.set(fixture.matchId, {
      home: { minPlayers: 2, sharesLineup: true },
      away: { minPlayers: 2, sharesLineup: true },
    });
    return {
      id: fixture.matchId,
      slug: fixture.slug,
      status: fixture.result?.outcome ? "settled" : "filling",
      squad: side(fixture.homeSquadId),
      awaySquad: side(fixture.awaySquadId),
      squadMatchSettings: {
        homeMinPlayers: 2, awayMinPlayers: 2, homeConfirmed: 0, awayConfirmed: 0,
        homeSharesLineup: true, awaySharesLineup: true, revision: 0,
      },
      organizerId: row.organizerUserId,
      homeSquadResponse: { status: "accepted", respondedAt: acceptedAt },
      opponentResponse: { status: "accepted", respondedAt: acceptedAt },
      hostId: row.organizerUserId,
      venue: fixture.venue,
      kickoffAt: fixture.kickoffAt,
      durationMin: 90,
      minPlayers: 4,
      maxPlayers: null,
      lockedAt: null,
      teamMode: "none",
      title: null,
      notes: null,
      counts: { confirmed: 0, guestsPending: 0, expectedTurnout: null, checkedIn: 0 },
      ratingReceived: null,
      lineup: {
        revision: 0, generatedAt: null, updatedAt: null, generated: false, isStale: false,
        teamColours: { a: "green", b: "white" },
      },
      players: [],
      roles: [{ kind: "ball", isRequired: true, claimedBy: null }],
      result: fixture.result,
      viewer: {
        isHost: row.organizerUserId === state.currentUserId,
        isOrganizer: row.organizerUserId === state.currentUserId,
        canManageMatch: row.organizerUserId === state.currentUserId,
        rsvp: null,
        canCheckIn: false, hasCheckedIn: false, canRate: false, hasRatedTeammates: false,
        attendance: "unknown", ratingsGiven: [],
      },
    };
  }
  /**
   * A seeded competition fixture becomes a match the first time something opens it, not at start:
   * seeding them all up front would add them to every demo projection (records, head-to-head,
   * pitch clashes, opponent suggestions) that the demo's other screens and tests are built on.
   */
  function openCompetitionFixture(matches: (fixture: { matchId: string; slug: string }) => boolean): MatchDetail | undefined {
    for (const row of competitions) {
      const fixture = row.fixtures.find(matches);
      if (!fixture) continue;
      const venue = fixtureVenues.find(candidate => candidate.name === fixture.venueName)
        ?? { ...fixtureVenues[0]!, name: fixture.venueName };
      const match = competitionMatch({ ...fixture, venue }, row);
      lazyCompetitionMatchIds.add(match.id);
      openedCompetitionMatches.set(match.id, match);
      return match;
    }
    return undefined;
  }


  const trailKind = (kind: string): NonNullable<MatchDetail["organizerTrail"]>[number]["kind"] | null => ({
    "match.opponent_accepted": "squad_accepted",
    "match.opponent_declined": "squad_declined",
    "match.result_reported": "result_reported",
    "match.result_corrected": "result_corrected",
    "match.result_disputed": "result_disputed",
    "match.kickoff_changed": "kickoff_changed",
    "match.venue_changed": "venue_changed",
  } as Record<string, NonNullable<MatchDetail["organizerTrail"]>[number]["kind"]>)[kind] ?? null;

  function recordOrganizerTrailEvent(event: Omit<MockOrganizerTrailEvent, "createdAt">): void {
    (state.organizerTrailEvents ??= []).push({ ...event, createdAt: state.now.toISOString() });
  }

  function organizerTrail(match: MatchDetail): MatchDetail["organizerTrail"] {
    if (match.organizerId !== state.currentUserId || !match.awaySquad) return null;
    const home = state.squads.find((squad) => squad.id === match.squad.id);
    const away = state.squads.find((squad) => squad.id === match.awaySquad?.id);
    const contactFor = (squad: MockSquad | undefined) => {
      if (!squad) return null;
      const ownerId = squad.memberIds.find((id) => mockSquadRole(squad, id) === "owner");
      const managerId = squad.memberIds.find((id) => mockSquadRole(squad, id) === "manager");
      const profile = state.players.find((player) => player.id === (ownerId ?? managerId));
      return profile ? { userId: profile.id, displayName: footballDisplayName(profile) } : null;
    };
    const homeContact = contactFor(home);
    const awayContact = contactFor(away);
    const organizer = state.players.find((player) => player.id === match.organizerId);
    return (state.organizerTrailEvents ?? []).filter((event) => event.matchId === match.id)
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt))
      .flatMap((event): NonNullable<MatchDetail["organizerTrail"]> => {
        const kind = trailKind(event.kind);
        if (kind === null) return [];
        const payloadSquadId = typeof event.payload?.squadId === "string" ? event.payload.squadId : null;
        const representedSide = event.payload?.representedSide === "home" || event.payload?.representedSide === "away"
          ? event.payload.representedSide
          : null;
        const squadId = payloadSquadId ?? (representedSide === "home"
          ? match.squad.id
          : representedSide === "away" ? match.awaySquad!.id : null);
        const contact = squadId === match.squad.id ? homeContact
          : squadId === match.awaySquad!.id ? awayContact : null;
        return [{
          kind,
          occurredAt: event.createdAt,
          actorName: event.userId === match.organizerId
            ? organizer ? footballDisplayName(organizer) : null
            : contact?.userId === event.userId ? contact.displayName : null,
          squadName: squadId === match.squad.id ? match.squad.name
            : squadId === match.awaySquad!.id ? match.awaySquad!.name : null,
        }];
      });
  }

  function createId(): string {
    idCounter += 1;
    return `90000000-0000-4000-8000-${String(idCounter).padStart(12, "0")}`;
  }

  function maySeeCompetition(row: MockCompetition): boolean {
    if (row.organizerUserId === state.currentUserId) return true;
    return row.competition.entries.some(entry => entry.status !== "declined" &&
      state.squads.find(squad => squad.id === entry.squadId)?.memberIds.includes(state.currentUserId));
  }

  function findCompetition(competitionId: string): MockCompetition {
    const row = competitions.find(candidate => candidate.competition.id === competitionId);
    if (!row || !maySeeCompetition(row)) throw new ApiClientError("not_found", "Competition not found");
    return row;
  }

  /** Keep the demo adapter on the server's projection boundary instead of persisting a stale count. */
  function projectedCompetition(row: MockCompetition): Competition {
    const acceptedCount = row.competition.entries.filter(entry => entry.status === "accepted").length;
    return {
      ...row.competition,
      progress: {
        completed: row.fixtures.filter(fixture => fixture.counted).length,
        total: row.competition.format === "league"
          ? acceptedCount < 2 ? 0 : acceptedCount * (acceptedCount - 1) / 2
          : Math.max(0, acceptedCount - 1),
      },
    };
  }

  function competitionDetail(row: MockCompetition): CompetitionDetail {
    const accepted = row.competition.entries.filter(entry => entry.status === "accepted");
    const isOrganizer = row.organizerUserId === state.currentUserId;
    const acceptedIds = new Set(accepted.map(entry => entry.squadId));
    return copy({
      competition: projectedCompetition(row),
      fixtures: row.fixtures,
      viewer: { isOrganizer },
      // The server's rule: the organiser sees the accepted squads' pitches it may schedule at.
      ...(isOrganizer ? { venues: venueCatalogue.filter(venue => !inactiveVenueIds.has(venue.id) && venue.squadId != null && acceptedIds.has(venue.squadId)) } : {}),
      ...(row.competition.format === "league"
        ? { table: leagueTable(row.competition.entries, row.fixtures) }
        : { bracket: accepted.length >= 4 ? knockoutBracket(row.competition.entries, row.fixtures) : [] }),
    });
  }

  function cancelCompetitionsForSquad(squadId: string): void {
    for (const row of competitions) {
      if (!row.competition.entries.some(entry =>
        entry.squadId === squadId && entry.status !== "declined")) continue;
      row.competition.status = "cancelled";
      // The server preserves played history and excludes cancelled future fixtures.
      row.fixtures = row.fixtures.filter(fixture => fixture.result !== null);
    }
  }

  function aggregateRows(): SquadResultRow[] {
    return state.matches.map(row => ({
      homeSquadId: row.squad.id, awaySquadId: row.awaySquad?.id ?? null,
      opponentName: row.opponentName, accepted: row.opponentResponse?.status === "accepted",
      cancelled: row.status === "cancelled",
      scheduledEnd: new Date(new Date(row.kickoffAt).getTime() + row.durationMin * 60_000),
      outcome: row.result?.outcome ?? null,
      forfeitedSide: row.result?.forfeitedSide ?? null,
      challengeClosesAt: row.result?.challengeClosesAt ? new Date(row.result.challengeClosesAt) : null,
      disputedAt: row.result?.status === "disputed" ? new Date(row.result.reportedAt ?? row.kickoffAt) : null,
      disputedBySquadId: row.result?.disputedBySide === "home" ? row.squad.id
        : row.result?.disputedBySide === "away" ? row.awaySquad?.id ?? null : null,
    }));
  }

  function memberSquad(squad: MockSquad): Squad {
    return { ...toSquad(squad, state.currentUserId), resultRecord: squadResultRecord(aggregateRows(), squad.id, state.now) };
  }

  function findMatch(matchId: string): MatchDetail {
    const match = state.matches.find((candidate) => candidate.id === matchId)
      ?? openedCompetitionMatches.get(matchId)
      ?? openCompetitionFixture(fixture => fixture.matchId === matchId);
    if (!match) {
      throw new ApiClientError("not_found", "Match not found");
    }
    assertMatchSquadsAvailable(match);
    return match;
  }

  function findBySlug(slug: string): MatchDetail {
    const match = state.matches.find((candidate) => candidate.slug === slug)
      ?? [...openedCompetitionMatches.values()].find(candidate => candidate.slug === slug)
      ?? openCompetitionFixture(fixture => fixture.slug === slug);
    if (!match) {
      throw new ApiClientError("not_found", "Match not found");
    }
    assertMatchSquadsAvailable(match);
    return match;
  }

  function assertMatchSquadsAvailable(match: MatchDetail): void {
    if (lazyCompetitionMatchIds.has(match.id)) return;
    const home = state.squads.find((squad) => squad.id === match.squad.id);
    const away = match.awaySquad
      ? state.squads.find((squad) => squad.id === match.awaySquad?.id)
      : undefined;
    const unconfirmedHomeGame = match.opponentResponse?.status !== "accepted" && state.now >= new Date(match.kickoffAt);
    if (!home || home.suspendedAt != null || (match.awaySquad && (!away || away.suspendedAt != null) && !unconfirmedHomeGame)) {
      throw new ApiClientError("not_found", "Match not found");
    }
  }

  function organizerHandoverSquadsAvailable(match: MatchDetail): boolean {
    const home = state.squads.find((squad) => squad.id === match.squad.id);
    const away = match.awaySquad
      ? state.squads.find((squad) => squad.id === match.awaySquad?.id)
      : undefined;
    return Boolean(home && away && home.archivedAt === null && home.suspendedAt == null &&
      away.archivedAt === null && away.suspendedAt == null);
  }

  function assertOrganizerHandoverSquadsAvailable(match: MatchDetail): void {
    if (!organizerHandoverSquadsAvailable(match)) {
      throw new ApiClientError("not_found", "Match not found");
    }
  }

  function organizerCandidateAvailable(userId: string): boolean {
    const candidate = state.players.find((player) => player.id === userId);
    return candidate !== undefined && !state.deletedUserIds.includes(userId) && candidate.suspendedAt == null;
  }

  function visibleToCurrentUser(match: MatchDetail): boolean {
    if (organizerOffers[match.id] === state.currentUserId) return true;
    if (match.status === "draft") {
      if (match.hostId === state.currentUserId) return true;
      if (match.organizerId == null) return false;
      return state.squads.some((squad) => {
        if (squad.id !== match.squad.id && squad.id !== match.awaySquad?.id) return false;
        if (!squad.memberIds.includes(state.currentUserId)) return false;
        const role = mockSquadRole(squad, state.currentUserId);
        return role === "owner" || role === "manager";
      });
    }
    if (match.hostId === state.currentUserId) return true;
    if (match.players.some((player) => player.userId === state.currentUserId)) return true;
    const homeVisible = state.squads.some((squad) =>
      squad.id === match.squad.id && squad.memberIds.includes(state.currentUserId));
    if (homeVisible) return true;
    if (!match.awaySquad) return false;
    const away = state.squads.find((squad) => squad.id === match.awaySquad?.id);
    if (!away?.memberIds.includes(state.currentUserId)) return false;
    const role = mockSquadRole(away, state.currentUserId);
    return match.opponentResponse?.status === "accepted" || role === "owner" || role === "manager";
  }

  function controlsMatch(match: MatchDetail): boolean {
    if (match.organizerId === state.currentUserId) return true;
    if (match.organizerId == null && match.hostId === state.currentUserId) return true;
    const home = state.squads.find((squad) => squad.id === match.squad.id);
    const homeRole = home?.memberIds.includes(state.currentUserId)
      ? mockSquadRole(home, state.currentUserId)
      : undefined;
    if (match.organizerId == null && (homeRole === "owner" || homeRole === "manager")) return true;
    if (match.opponentResponse?.status !== "accepted" || !match.awaySquad) return false;
    const away = state.squads.find((squad) => squad.id === match.awaySquad?.id);
    const awayRole = away?.memberIds.includes(state.currentUserId)
      ? mockSquadRole(away, state.currentUserId)
      : undefined;
    return awayRole === "owner" || awayRole === "manager";
  }

  function controlsRoster(match: MatchDetail): boolean {
    if (match.organizerId === state.currentUserId) return false;
    if (match.organizerId == null) {
      const controlsHome = controlledSideIds(match).includes(match.squad.id);
      const controlsAway = match.awaySquad != null &&
        controlledSideIds(match).includes(match.awaySquad.id);
      return controlsHome || (match.opponentResponse?.status === "accepted" && controlsAway);
    }
    return match.homeSquadResponse?.status === "accepted" &&
      match.opponentResponse?.status === "accepted" && controlledSideIds(match).length > 0;
  }

  function canInitiateHostTransfer(match: MatchDetail): boolean {
    if (match.organizerId != null) return false;
    if (match.hostId === state.currentUserId) return true;
    if (!match.awaySquad) return false; // Ordinary matches retain current-host-only transfer.
    const home = state.squads.find((squad) => squad.id === match.squad.id);
    if (!home || home.archivedAt !== null || home.suspendedAt != null ||
        !home.memberIds.includes(state.currentUserId)) return false;
    const role = mockSquadRole(home, state.currentUserId);
    return role === "owner" || role === "manager";
  }

  function memberSideIds(match: MatchDetail, userId: string): string[] {
    return state.squads.flatMap((squad) =>
      (squad.id === match.squad.id || squad.id === match.awaySquad?.id) &&
      squad.archivedAt === null && squad.suspendedAt == null && squad.memberIds.includes(userId)
        ? [squad.id]
        : []);
  }

  function controlledSideIds(match: MatchDetail): string[] {
    // Per-match organiser identity never gains a side by joining or managing a squad later.
    if (match.organizerId === state.currentUserId) return [];
    return state.squads.flatMap((squad) => {
      if (squad.id !== match.squad.id && squad.id !== match.awaySquad?.id) return [];
      const role = squad.archivedAt === null && squad.suspendedAt == null && squad.memberIds.includes(state.currentUserId)
        ? mockSquadRole(squad, state.currentUserId)
        : undefined;
      const controls = (match.organizerId == null && squad.id === match.squad.id &&
        match.hostId === state.currentUserId) ||
        role === "owner" || role === "manager";
      return controls ? [squad.id] : [];
    });
  }

  function reachSideIds(match: MatchDetail): string[] {
    if (match.organizerId === state.currentUserId) return [];
    return [...new Set([...controlledSideIds(match), ...memberSideIds(match, state.currentUserId)])]
      .filter(squadId => squadId === match.squad.id || match.opponentResponse?.status === "accepted");
  }

  function resolveRosterSide(
    match: MatchDetail,
    requestedSquadId: string | undefined,
    availableSquadIds: readonly string[],
    unavailableCode: ApiErrorCode = "forbidden",
  ): string | null {
    const resolved = resolveSquadRosterSide({
      homeSquadId: match.squad.id,
      awaySquadId: match.awaySquad?.id ?? null,
      opponentStatus: match.opponentResponse?.status ?? null,
    }, requestedSquadId, availableSquadIds);
    if (resolved.ok) return resolved.squadId;
    if (resolved.reason === "closed") {
      throw new ApiClientError("rsvp_closed", "This squad match is not accepting roster changes");
    }
    if (resolved.reason === "unavailable") {
      throw new ApiClientError(unavailableCode, "No eligible squad side is available");
    }
    throw new ApiClientError(
      "validation_failed",
      resolved.reason === "ambiguous"
        ? "Choose which squad side this player represents"
        : "That squad side is not available for this match",
    );
  }

  function controlsPlayerSide(match: MatchDetail, squadId: string | null): boolean {
    if (!match.awaySquad) return controlledSideIds(match).includes(match.squad.id);
    if (squadId === match.squad.id) return controlledSideIds(match).includes(match.squad.id);
    return match.opponentResponse?.status === "accepted" &&
      squadId === match.awaySquad.id && controlledSideIds(match).includes(match.awaySquad.id);
  }

  function hasActiveProfileAccount(userId: string | null): userId is string {
    return userId !== null &&
      !state.deletedUserIds.includes(userId) &&
      state.players.some((player) => player.id === userId && player.suspendedAt == null);
  }

  function contextForCurrentViewer(match: MatchDetail, operation: "read" | "write" | "preference", requestedSquadId?: string) {
    if (!match.awaySquad) {
      if (requestedSquadId !== undefined) throw new ApiClientError("forbidden", "No squad-match side is available");
      return { viewerSquadId: null, selectionNeeded: false };
    }
    const controlled = controlledSideIds(match).filter(id => id === match.squad.id ||
      operation === "read" || match.opponentResponse?.status === "accepted");
    const resolution = resolveSquadLineupContext({
      homeSquadId: match.squad.id, awaySquadId: match.awaySquad.id,
      rosterSquadId: currentRosterPlayer(match)?.squadId ?? null,
      activeMemberSquadIds: memberSideIds(match, state.currentUserId).filter(id =>
        id === match.squad.id || match.opponentResponse?.status === "accepted"),
      controlledSquadIds: controlled, operation, requestedSquadId,
    });
    if (!resolution.ok) throw new ApiClientError("forbidden", resolution.reason === "selection_required"
      ? "Choose the squad side you represent" : "That squad side is not available to you");
    return { viewerSquadId: resolution.viewerSquadId, selectionNeeded: resolution.selectionNeeded };
  }

  function detailForCurrentViewer(match: MatchDetail, sideSquadId?: string): MatchDetail {
    // A degraded read may omit the unavailable away ref, but must not turn its
    // persisted roster into ordinary-match assignments or forget its consent.
    const canonical = state.matches.find(candidate => candidate.id === match.id) ?? match;
    const context = contextForCurrentViewer(canonical, "read", sideSquadId);
    const opponent = context.viewerSquadId === canonical.squad.id
      ? canonical.awaySquad
      : context.viewerSquadId === canonical.awaySquad?.id
        ? canonical.squad
        : null;
    const account = state.players.find(player => player.id === state.currentUserId);
    const override = state.lineupPreferences?.find(row => row.userId === state.currentUserId &&
      row.matchId === match.id && row.squadId === context.viewerSquadId);
    const visiblePlayers = match.players.filter((player) => {
      if (player.source !== "web_guest" || player.isVerified) return true;
      const squadId = canonical.awaySquad ? player.squadId ?? canonical.squad.id : null;
      return controlsPlayerSide(canonical, squadId);
    });
    const viewer = match.players.find((player) => player.userId === state.currentUserId);
    const activeViewer = hasActiveProfileAccount(state.currentUserId)
      ? mockRatingMember(canonical, state.squads, state.players, state.currentUserId) : null;
    const windowOpen = match.status === "completed" &&
      state.ratingsRevealedAt[match.id] === undefined &&
      ratingWindowIsOpen(match, state.now, state.ratingsRevealedAt) &&
      activeViewer !== null;
    const remindSides = reachSideIds(canonical);
    const remindSquadId = context.viewerSquadId
      ? remindSides.includes(context.viewerSquadId) ? context.viewerSquadId : null
      : remindSides[0] ?? null;
    const reminderKey = remindSquadId ? `${match.id}:${remindSquadId}` : null;
    const reminderSentAt = reminderKey ? squadReminderSentAt.get(reminderKey) : undefined;
    const remindAvailableAt = reminderSentAt
      ? new Date(reminderSentAt.getTime() + 30 * 60_000)
      : null;
    const canRemindSquad = remindSquadId !== null && acceptsMatchActions(canonical.status) &&
      (remindAvailableAt === null || remindAvailableAt <= state.now);
    const canPingSquadMember = remindSquadId !== null && acceptsMatchActions(canonical.status);
    const players = visiblePlayers.map((player) => {
      const profile = state.players.find((candidate) => candidate.id === player.userId);
      const projected = profile ? withMvpAwards(profile) : null;
      const activeCandidate = hasActiveProfileAccount(player.userId)
        ? player
        : { ...player, userId: null };
      const blocked = player.userId !== null && (
        blockedUsers.some((block) => block.blockedUserId === player.userId) ||
        blockedByUsers.has(player.userId)
      );
      return {
        ...player,
        rating: projected?.rating ?? player.rating,
        displayedBadge: projected?.displayedBadge ?? null,
        showAsRatingCandidateToViewer: showAsRatingCandidateToViewer(
          activeViewer,
          activeCandidate,
          {
            windowOpen,
            blocked,
            homeSquadId: match.squad.id,
            awaySquadId: match.awaySquad?.id ?? null,
            rateeAllowsCrossSquadRatings: profile?.allowCrossSquadRatings ?? false,
          },
        ),
        showAsMvpCandidateToViewer: canVoteForMvp(viewer, player, {
          windowOpen,
          // A viewer-safe read may omit a block the viewer created, but never disclose that the
          // candidate blocked them. The write below still checks both directions.
          blocked: player.userId !== null &&
            blockedUsers.some((block) => block.blockedUserId === player.userId),
          homeSquadId: match.squad.id,
          awaySquadId: match.opponentResponse?.status === "accepted"
            ? match.awaySquad?.id ?? null
            : null,
        }),
      };
    });
    const voteKey = `${match.id}:${state.currentUserId}`;
    const storedMvpPlayerId = state.mvpVotes?.[voteKey] ?? null;
    const selectedMvpPlayerId = match.players.some(player => player.id === storedMvpPlayerId &&
      player.userId !== state.currentUserId) ? storedMvpPlayerId : null;
    const acceptedAway = match.opponentResponse?.status === "accepted" ? match.awaySquad : null;
    const mvpResult = match.status !== "completed" && match.status !== "settled"
      ? null
      : match.attendanceUnrecorded || state.ratingsRevealedAt[match.id] === undefined
        ? { status: "pending" as const }
        : {
          status: "revealed" as const,
          contests: (acceptedAway ? [match.squad, acceptedAway] : [null]).map((squad) => {
            const ballots = Object.entries(state.mvpVotes ?? {}).flatMap(([key, candidatePlayerId]) => {
              if (!key.startsWith(`${match.id}:`)) return [];
              const voterUserId = key.slice(match.id.length + 1);
              const voter = match.players.find((player) => player.userId === voterUserId);
              const candidate = match.players.find((player) => player.id === candidatePlayerId);
              const context = {
                homeSquadId: match.squad.id,
                awaySquadId: acceptedAway?.id ?? null,
              };
              if (!voter || !candidate || candidate.userId === voterUserId || mvpContestKey(voter, context) !== mvpContestKey(candidate, context)) return [];
              if (squad !== null && mvpContestKey(voter, context) !== squad.id) return [];
              return [{ candidatePlayerId }];
            });
            const outcome = settleMvpContest(ballots);
            return {
              squad,
              outcome: outcome.status === "not_enough"
                ? outcome
                : {
                    status: "awarded" as const,
                    winners: outcome.winnerPlayerIds.flatMap((playerId) => {
                      const player = players.find((candidate) => candidate.id === playerId);
                      return player ? [{
                        playerId: player.id,
                        userId: player.userId,
                        displayName: player.displayName,
                        avatarUrl: player.avatarUrl,
                      }] : [];
                    }),
                  },
            };
          }),
          };
    const formHistory = new Map((state.ratingHistory ?? []).filter(row => row.matchId === match.id).map(row => [row.userId, row]));
    const detail = copy({
      ...match,
      dayRanking: dayRankingForMatch({ ...match, players }, state.ratings.filter(rating => rating.matchId === match.id), state.currentUserId,
        new Map(state.players.map(player => [player.id, player.showDayRating !== false])),
        new Map(Object.entries(latenessAudits.get(match.id) ?? {}).map(([id, audit]) => [id, audit.adjustedDayScore])), state.now,
        new Map(state.players.map(player => {
          const history = formHistory.get(player.id);
          return [player.id, { overall: history?.before ?? player.rating,
            matchScore: latenessAudits.get(match.id)?.[player.id]?.adjustedEngineScore ?? history?.matchScore ?? null }];
        }))),
      recapRatings: match.recapRatings?.map(row => {
        const player = players.find(player => player.id === row.playerId);
        const audit = player?.userId ? latenessAudits.get(match.id)?.[player.userId] : undefined;
        return audit ? { ...row, dayRating: Math.round(audit.adjustedDayScore) } : row;
      }),
      // #328: the stars follow the rule this reveal recorded, as the server's do.
      ...(match.ratingReceived?.status === "revealed" && latenessAudits.get(match.id)?.[state.currentUserId]
        ? {ratingReceived:{...match.ratingReceived,
          averageStars: receivedAverageStars(state.ratings.filter(rating => rating.matchId === match.id &&
            rating.rateeId === state.currentUserId && rating.raterId !== rating.rateeId).map(rating => engineScoreToRatingStars(rating.overall)),
            recordedAveraging(latenessAudits.get(match.id)![state.currentUserId]!)),
          adjustment:{...ratingAdjustment(latenessAudits.get(match.id)![state.currentUserId]!),
            latenessRestored: recruitingFor(state.players.find(player => player.id === state.currentUserId)!).restoredByMatch[match.id] ?? 0}}} : {}),
      organizerTrail: organizerTrail(canonical),
      headToHead: context.viewerSquadId && opponent
        ? squadHeadToHead(aggregateRows(), context.viewerSquadId, opponent, state.now)
        : null,
      viewer: { ...match.viewer,
        historyRemovalAvailableAt: canonical.status === 'cancelled' && controlsMatch(canonical) && !canonical.hiddenFromHistoryAt
          ? historyRemovalAvailableAt(canonical.notPlayedAt ?? state.now, canonical.notPlayedAt).toISOString() : null,
        canRemoveFromHistory: canRemoveFromHistory({ cancelled: canonical.status === 'cancelled', controller: controlsMatch(canonical),
          hiddenAt: canonical.hiddenFromHistoryAt, availableAt: historyRemovalAvailableAt(canonical.notPlayedAt ?? state.now, canonical.notPlayedAt), now: state.now }),
        canRate: windowOpen,
        newPlayersToRate: windowOpen ? newPlayersToRate({
          lastSubmittedAt: state.ratings.some(r => r.matchId === match.id && r.raterId === state.currentUserId && r.submittedAt)
            ? Math.max(...state.ratings.filter(r => r.matchId === match.id && r.raterId === state.currentUserId && r.submittedAt).map(r => Date.parse(r.submittedAt!))) : null,
          ratedUserIds: new Set(state.ratings.filter(r => r.matchId === match.id && r.raterId === state.currentUserId).map(r => r.rateeId)),
          candidates: players.map(player => ({ userId: player.userId, eligible: player.showAsRatingCandidateToViewer === true,
            addedAt: null, presentAt: player.attendanceVouchedBy?.at ? Date.parse(player.attendanceVouchedBy.at)
              : player.checkedInAt ? Date.parse(player.checkedInAt) : null })),
        }) : 0,
        canOfferOrganizer: match.viewer.canOfferOrganizer === true &&
          (organizerOffers[match.id] == null || !organizerCandidateAvailable(organizerOffers[match.id]!)),
        canAcceptOrganizerOffer: organizerOffers[match.id] === state.currentUserId &&
          organizerCandidateAvailable(state.currentUserId) &&
          canonical.organizerId == null && canonical.status !== "cancelled" &&
          organizerHandoverSquadsAvailable(canonical) &&
          (canonical.result?.revision ?? 0) === 0,
        hasRatingCandidates: players.some((player) =>
          player.showAsRatingCandidateToViewer === true),
        canVoteMvp: windowOpen && players.some((player) =>
          player.showAsMvpCandidateToViewer === true),
        hasVotedMvp: selectedMvpPlayerId !== null,
        mvpVotePlayerId: selectedMvpPlayerId,
        canRemindSquad,
        canAddPlayer: controlsRoster(canonical) && state.ratingsRevealedAt[match.id] == null && !["draft", "cancelled", "settled"].includes(canonical.status) &&
          state.now < mockRatingRevealAt(canonical),
        canPingSquadMember,
        remindSquadId,
        remindSquadAvailableAt: remindAvailableAt?.toISOString() ?? null,
        viewerSquadId: context.viewerSquadId,
        sideSelectionNeeded: context.selectionNeeded, lineupView: null, lineupPreferenceRevision: null },
      lineup: { ...match.lineup, preference: match.squadMatchSettings ? {
        accountMode: account?.lineupViewMode ?? "both", overrideMode: override?.mode ?? null,
        revision: account?.lineupViewRevision ?? 0,
      } : null },
      players,
      mvpResult,
      counts: {
        ...match.counts,
        guestsPending: players.filter((player) =>
          player.source === "web_guest" && !player.isVerified).length,
      },
      invitationState: match.opponentResponse ? {
        isOpen: match.opponentResponse.status === "pending" && match.status !== "cancelled" && state.now < new Date(match.kickoffAt),
        closesAt: match.kickoffAt,
        confirmation: match.opponentResponse.status === "pending" && state.now >= new Date(match.kickoffAt)
          ? "unconfirmed" as const : match.opponentResponse.status,
      } : null,
      squadMatchSettings: match.squadMatchSettings ? {
        ...match.squadMatchSettings,
        homeConfirmed: match.players.filter(player => countsAsConfirmed(player) && player.squadId === match.squad.id).length,
        awayConfirmed: match.players.filter(player => countsAsConfirmed(player) && player.squadId === canonical.awaySquad?.id).length,
      } : null,
    });
    return projectSquadMatchDetail(detail, {
      context,
      awaySquadId: canonical.awaySquad?.id,
      awayAvailable: canonical.awaySquad == null || match.awaySquad != null,
      homeSource: match.lineup.sideSources?.home ?? null, awaySource: match.lineup.sideSources?.away ?? null,
      accountMode: account?.lineupViewMode ?? "both", overrideMode: override?.mode ?? null,
    });
  }

  function privateProfileForCurrentViewer(): MyProfile {
    const player = state.players.find(candidate => candidate.id === state.currentUserId);
    if (!player) throw new ApiClientError("unauthorized", "No signed-in player");
    const { history: _history, appModeChosenAt: _appModeChosenAt, ...summaryPlayer } =
      withMvpAwards(player);
    return copy({ ...summaryPlayer, supportsSquadMatchSettings: true,
      recruiting: recruitingFor(player),
      showDayRating: player.showDayRating !== false,
      lineupViewMode: player.lineupViewMode ?? "both", lineupViewRevision: player.lineupViewRevision ?? 0,
      allowCrossSquadRatings: player.allowCrossSquadRatings ?? false,
      appMode: player.appMode ?? "playing", appModeChosen: player.appModeChosenAt != null,
      canOrganize: true });
  }

  function generatedLineup(match: MatchDetail): SaveLineupInput["assignments"] {
    const eligible = eligibleLineupPlayers(match);
    const candidates = eligible.filter(countsAsConfirmed).map((row) => {
      const profile = state.players.find((player) => player.id === row.userId);
      return {
        playerId: row.id,
        rating: profile ? withMvpAwards(profile).rating : null,
        positions: profile?.positions ?? row.preferredPositions ?? [],
        confirmedAt: row.rsvpAt,
      };
    });
    if (eligible.some((player) =>
      match.awaySquad && player.squadId !== match.squad.id && player.squadId !== match.awaySquad.id)) {
      throw new ApiClientError("lineup_conflict", "A squad roster player has no valid persisted side");
    }
    const fixedTeams = match.awaySquad || match.opponentName != null
      ? new Map(eligible.map((player) => [player.id,
          match.awaySquad && player.squadId === match.awaySquad.id ? "b" as const : "a" as const]))
      : null;
    const formation = null;
    return fillLineupFormation(candidates, formation, fixedTeams, match.maxPlayers,
      !match.awaySquad && match.opponentName != null,
      match.awaySquad != null);
  }

  function findVisibleMatch(matchId: string): MatchDetail {
    const match = findMatch(matchId);
    assertMatchSquadsAvailable(match);
    if (!visibleToCurrentUser(match)) {
      throw new ApiClientError("not_found", "Match not found");
    }
    return match;
  }

  function absorbLegacyWaitlist(match: MatchDetail): MatchDetail {
    // The first roster write folds every verified legacy row into its persisted squad bench.
    // Preserve `rsvpAt`: it decides who starts and who moves up within that side.
    for (const player of match.players) {
      if (player.rsvp === "waitlist" && player.isVerified) player.rsvp = "in";
    }
    return match;
  }

  function updated(match: MatchDetail): MatchDetail {
    // Squad writes share the server's pre-kickoff assurance boundary. Acceptance is
    // not the only way to cross it: approval, RSVP and role writes can lock/recover.
    // Ordinary fixtures retain their existing lifecycle; this is the fixed-side seam.
    let generateOnLock = false;
    if (match.awaySquad && acceptsMatchActions(match.status) && new Date(match.kickoffAt) > state.now) {
      const confirmed = match.players.filter(countsAsConfirmed);
      const ready = squadThresholdsSatisfied({ homeSquadId: match.squad.id, awaySquadId: match.awaySquad.id,
        accepted: match.opponentResponse?.status === "accepted", minPlayers: match.minPlayers,
        homeMinPlayers: match.squadMatchSettings?.homeMinPlayers ?? null,
        awayMinPlayers: match.squadMatchSettings?.awayMinPlayers ?? null }, confirmed) &&
        match.roles.every(role => !role.isRequired || role.claimedBy !== null);
      generateOnLock = ready && match.status !== "locked";
      match.status = ready ? "locked" : match.lockedAt === null ? "filling" : "at_risk";
      if (generateOnLock) {
        match.lockedAt ??= state.now.toISOString();
        match.players = match.players.map(player =>
          player.rsvp === "conditional" ? { ...player, rsvp: "in" as const } : player);
      }
    }
    const result = recompute(match, state.players, state.squads, state.currentUserId, state.now,
      state.ratings, state.ratingsRevealedAt, state.resultReportedBy);
    if (generateOnLock) return storeLineup(result, automaticLineup(result, true), (manualLineupTeams.get(result.id)?.size ?? 0) === 0, undefined, undefined, true, true);
    if (!result.awaySquad && result.teamMode === "auto" &&
      result.lineup.generatedAt === null && eligibleLineupPlayers(result).length > 0) {
      return storeLineup(result, generatedLineup(result), true);
    }
    const snapshot = lineupRosterSnapshots.get(result.id);
    const currentRoster = automaticLineupPlayers(result).map((player) => player.id).sort();
    const rosterChanged = snapshot !== undefined &&
      (snapshot.length !== currentRoster.length || snapshot.some((id, index) => id !== currentRoster[index]));
    if (result.lineup.generatedAt !== null && rosterChanged) {
      const changedTeams = new Set<'a'|'b'>();
      for (const id of new Set([...(snapshot ?? []), ...currentRoster])) {
        if (snapshot?.includes(id) === currentRoster.includes(id)) continue;
        const player = result.players.find(row=>row.id===id);
        const team = player?.squadId===result.awaySquad?.id ? 'b' : 'a';
        const source = team==='a' ? result.lineup.sideSources?.home : result.lineup.sideSources?.away;
        if (!result.squadMatchSettings || source != null) changedTeams.add(team);
      }
      if (changedTeams.size) {
        return storeLineup(result,automaticLineup(result,false,changedTeams),result.lineup.generated,undefined,undefined,true);
      }
      lineupRosterSnapshots.set(result.id,currentRoster);
    }
    if (
      result.lineup.generatedAt !== null &&
      !result.squadMatchSettings && result.lineup.generated && result.lineup.isStale
    ) {
      const assignments = automaticLineup(result);
      return storeLineup(match, assignments, true, undefined, undefined, true);
    }
    const index = state.matches.findIndex((candidate) => candidate.id === match.id);
    const stored = { ...result, awaySquad: match.awaySquad };
    if (index >= 0) state.matches[index] = stored;
    else if (openedCompetitionMatches.has(match.id)) openedCompetitionMatches.set(match.id, stored);
    return detailForCurrentViewer(result);
  }

  function currentRosterPlayer(match: MatchDetail): MatchPlayer | undefined {
    return match.players.find((player) => player.userId === state.currentUserId);
  }

  function assertLineupWriteAllowed(match: MatchDetail, sideSquadId?: string): void {
    assertMatchSquadsAvailable(match);
    if (match.squadMatchSettings) {
      if (sideSquadId === undefined) throw new ApiClientError("forbidden", "Use the updated side-owned lineup editor");
      contextForCurrentViewer(match, "write", sideSquadId);
    } else if (sideSquadId !== undefined) {
      throw new ApiClientError("forbidden", "This match uses the legacy lineup editor");
    }
    if (!controlsRoster(match)) {
      throw new ApiClientError("forbidden", "Only a match controller can change the lineup");
    }
    if (match.status === "cancelled") {
      throw new ApiClientError("match_cancelled", "This match was cancelled");
    }
    if (match.awaySquad && match.opponentResponse?.status !== "accepted" && sideSquadId !== match.squad.id) {
      throw new ApiClientError("rsvp_closed", "The opponent must accept before setting a squad lineup");
    }
    const closes = controllerLineupClosesAt({ ...match, kickoffAt: new Date(match.kickoffAt),
      endedAt: match.endedAt ? new Date(match.endedAt) : null,
      ratingsRevealAt: mockRatingRevealAt(match),
      ratingsRevealedAt: state.ratingsRevealedAt[match.id] ? new Date(state.ratingsRevealedAt[match.id]!) : null });
    if (!closes || state.now >= closes) {
      throw new ApiClientError("rsvp_closed", "The lineup is closed after ratings reveal");
    }
  }

  function eligibleLineupPlayers(match: MatchDetail): MatchPlayer[] {
    return match.players.filter(lineupEligible);
  }

  function automaticLineupPlayers(match: MatchDetail): MatchPlayer[] {
    const remembered = lineupBenchSnapshots.get(match.id) ?? [];
    return eligibleLineupPlayers(match).filter(player => countsAsConfirmed(player)
      || player.lineupSlot !== null || remembered.includes(player.id));
  }

  function validateCompleteLineup(match: MatchDetail, input: SaveLineupInput): void {
    const eligible = eligibleLineupPlayers(match);
    const eligibleIds = new Set(eligible.map((player) => player.id));
    const playerIds = new Set<string>();
    const slotIds = new Set<string>();
    for (const assignment of input.assignments) {
      if (!eligibleIds.has(assignment.playerId)) {
        throw new ApiClientError("lineup_conflict", "Only lineup-eligible roster players may hold a lineup slot");
      }
      if (playerIds.has(assignment.playerId)) {
        throw new ApiClientError("validation_failed", "A player may appear only once");
      }
      playerIds.add(assignment.playerId);
      if (match.opponentName != null && !match.awaySquad && assignment.team !== "a") {
        throw new ApiClientError("lineup_conflict", "A squad player cannot be moved to the opposing side");
      }
      if (match.awaySquad) {
        const player = eligible.find((row) => row.id === assignment.playerId);
        const expectedTeam = player?.squadId === match.squad.id
          ? "a"
          : player?.squadId === match.awaySquad.id
            ? "b"
            : null;
        if (expectedTeam !== assignment.team) {
          throw new ApiClientError("lineup_conflict", "A squad player cannot be moved to the opposing side");
        }
      }
      const slotId = `${assignment.team}:${assignment.slot.position}:${assignment.slot.ordinal}`;
      if (slotIds.has(slotId)) {
        throw new ApiClientError("validation_failed", "A lineup slot may be used only once");
      }
      slotIds.add(slotId);
    }
    // Balance is a planning rule; after kickoff the saved sides record who actually played.
    if (!match.awaySquad && match.opponentName == null && state.now < new Date(match.kickoffAt)) {
      const teams = (["a", "b"] as const).map((team) => input.assignments.filter((row) => row.team === team));
      if (Math.abs((teams[0]?.length ?? 0) - (teams[1]?.length ?? 0)) > 1) {
        throw new ApiClientError("validation_failed", "Teams must differ by at most one player");
      }
    }
    for (const team of ["a", "b"] as const) {
      const rows = input.assignments.filter((assignment) => assignment.team === team);
      for (const position of ["gk", "def", "mid", "fwd"] as const) {
        const ordinals = rows.filter((row) => row.slot.position === position)
          .map((row) => row.slot.ordinal).sort((left, right) => left - right);
        if (ordinals.some((ordinal, index) => ordinal !== index + 1)) {
          throw new ApiClientError("validation_failed", "Lineup slot numbers must be contiguous");
        }
      }
    }
  }

  function sideFirstRelease(match: MatchDetail, sideSquadId?: string): boolean {
    if (sideSquadId === undefined || !match.squadMatchSettings) return match.lineup.generatedAt === null;
    return sideSquadId === match.squad.id
      ? match.lineup.sideSources?.home == null
      : match.lineup.sideSources?.away == null;
  }

  function recordLineupNotification(
    match: MatchDetail,
    assignments: SaveLineupInput["assignments"],
    sideSquadId?: string,
  ): void {
    if (state.now >= mockMatchEndsAt(match)) return;
    const firstRelease = sideFirstRelease(match, sideSquadId);
    const inPlay = state.now >= new Date(match.kickoffAt);
    const rows = eligibleLineupPlayers(match).filter((player) =>
      sideSquadId === undefined || player.squadId === sideSquadId);
    const userIds = lineupChangeNotificationUserIds(rows.map((player) => ({
      playerId: player.id,
      userId: player.userId,
      team: player.team,
      slot: player.lineupSlot,
    })), assignments, state.currentUserId, firstRelease || inPlay);
    if (userIds.length === 0) return;
    const kind = inPlay
      ? "changed_in_play" as const
      : match.lockedAt !== null
        ? firstRelease ? "released" as const : "updated" as const
        : null;
    if (kind !== null) (state.lineupNotifications ??= []).push({ matchId: match.id, kind, userIds });
  }

  function storeLineup(
    match: MatchDetail,
    assignments: SaveLineupInput["assignments"],
    generated: boolean,
    teamColours?: SaveLineupInput["teamColours"],
    sideSquadId?: string,
    preserveUnstartedSources = false,
    automaticOnLock = false,
  ): MatchDetail {
    if (!preserveUnstartedSources) {
      const manual = new Set(manualLineupTeams.get(match.id) ?? []);
      for (const team of ['a','b'] as const) {
        if (sideSquadId !== undefined && sideSquadId !== (team==='a' ? match.squad.id : match.awaySquad?.id)) continue;
        if (generated) manual.delete(team); else manual.add(team);
      }
      manualLineupTeams.set(match.id,manual);
    }
    const byPlayer = new Map(assignments.map((assignment) => [assignment.playerId, assignment]));
    for (const player of match.players) {
      if (sideSquadId !== undefined && player.squadId !== sideSquadId) continue;
      const assignment = byPlayer.get(player.id);
      player.team = assignment?.team ?? null;
      player.lineupSlot = assignment?.slot ?? null;
    }
    const now = state.now.toISOString();
    match.lineup = {
      revision: match.lineup.revision + 1,
      generatedAt: match.lineup.generatedAt ?? now,
      updatedAt: now,
      generated,
      isStale: false,
      teamColours: teamColours ?? match.lineup.teamColours,
      afterFullTimeEdit: state.now >= mockMatchEndsAt(match) ? {
        at: now, displayName: footballDisplayName(state.players.find(player => player.id === state.currentUserId) ?? { displayName: "Match controller", nickname: null }),
      } : match.lineup.afterFullTimeEdit ?? null,
      ...(match.squadMatchSettings ? { sideSources: {
        home: preserveUnstartedSources ? match.lineup.sideSources?.home ?? (automaticOnLock ? "generated" as const : null) : sideSquadId === match.awaySquad?.id ? match.lineup.sideSources?.home ?? null
          : generated && preserveUnstartedSources && match.lineup.sideSources?.home == null ? null
          : generated && sideSquadId === undefined && match.lineup.sideSources?.home === "manual"
            ? "manual" as const : generated ? "generated" as const : "manual" as const,
        away: preserveUnstartedSources ? match.lineup.sideSources?.away ?? (automaticOnLock ? "generated" as const : null) : sideSquadId === match.squad.id ? match.lineup.sideSources?.away ?? null
          : generated && preserveUnstartedSources && match.lineup.sideSources?.away == null ? null
          : generated && sideSquadId === undefined && match.lineup.sideSources?.away === "manual"
            ? "manual" as const : generated ? "generated" as const : "manual" as const,
      } } : {}),
    };
    const remembered = lineupBenchSnapshots.get(match.id) ?? [];
    // Capture bench choices at the write, rather than inferring them after a later RSVP clears a slot.
    lineupBenchSnapshots.set(match.id, eligibleLineupPlayers(match).filter(player => player.lineupSlot === null && (
      countsAsConfirmed(player)
      || (!preserveUnstartedSources && !generated && (sideSquadId === undefined || player.squadId === sideSquadId))
      || ((preserveUnstartedSources || (sideSquadId !== undefined && player.squadId !== sideSquadId)) && remembered.includes(player.id))))
      .map(player => player.id));
    lineupRosterSnapshots.set(match.id, automaticLineupPlayers(match).map(player => player.id).sort());
    return updated(match);
  }

  function automaticLineup(match: MatchDetail, includeUnstarted = false, changedTeams?: ReadonlySet<"a"|"b">): SaveLineupInput["assignments"] {
    const generated = generatedLineup(match);
    const canonical = match.players.flatMap(player=>player.team && player.lineupSlot
      ? [{playerId:player.id,team:player.team,slot:player.lineupSlot}] : []);
    const eligible = eligibleLineupPlayers(match);
    const fixedTeams = match.awaySquad || match.opponentName != null ? new Map(eligible.map(player=>[player.id,
      player.squadId===match.awaySquad?.id ? 'b' as const : 'a' as const])) : null;
    const assigned = new Set(canonical.map(row=>row.playerId));
    const knownBench = lineupBenchSnapshots.get(match.id) ?? [];
    const preserved = extendManualLineup(eligible.filter(player=>countsAsConfirmed(player) || assigned.has(player.id)).map(player=>({playerId:player.id,rating:state.players.find(profile=>profile.id===player.userId)?.rating ?? null,
      positions:state.players.find(profile=>profile.id===player.userId)?.positions ?? player.preferredPositions ?? [],confirmedAt:player.rsvpAt})),canonical,fixedTeams,match.maxPlayers,!!match.awaySquad,knownBench);
    const manual = manualLineupTeams.get(match.id) ?? new Set();
    return (['a','b'] as const).flatMap(team=>{
      const source=team==='a' ? match.lineup.sideSources?.home : match.lineup.sideSources?.away;
      const unstarted=!!match.squadMatchSettings && source==null && !includeUnstarted;
      return (unstarted || (fixedTeams && changedTeams && !changedTeams.has(team)) ? canonical : manual.has(team) ? preserved : generated).filter(row=>row.team===team);
    });
  }

  function writeSideLineup(matchId: string, input: GenerateSideLineupInput | SaveSideLineupInput,
    generated: boolean): MatchDetail {
    const match = findMatch(matchId);
    assertLineupWriteAllowed(match, input.sideSquadId);
    if (input.expectedRevision !== match.lineup.revision ||
      input.expectedSettingsRevision !== match.squadMatchSettings?.revision) {
      throw new ApiClientError("lineup_conflict", "The lineup or sharing changed. Refresh before saving");
    }
    const sideMatch = { ...match, players: match.players.filter(player => player.squadId === input.sideSquadId) };
    const assignments = "assignments" in input ? input.assignments : generatedLineup(sideMatch);
    validateCompleteLineup(sideMatch, { expectedRevision: input.expectedRevision, assignments });
    recordLineupNotification(match, assignments, input.sideSquadId);
    storeLineup(match, assignments, generated, undefined, input.sideSquadId);
    return detailForCurrentViewer(state.matches.find(candidate => candidate.id === match.id) ?? match, input.sideSquadId);
  }

  function passHost(match: MatchDetail, nomineeId: string | null): void {
    const candidates = match.players.filter((player) =>
      player.userId !== null &&
      player.userId !== match.hostId &&
      (!match.awaySquad || (
        player.squadId === match.squad.id &&
        state.squads.find((squad) => squad.id === match.squad.id)?.memberIds.includes(player.userId)
      )) &&
      countsAsConfirmed(player));
    const explicit = nomineeId
      ? candidates.find((player) => player.userId === nomineeId)
      : undefined;
    const automatic = [...candidates].sort((left, right) => {
      const rateDifference = playerRate(state.players.find((player) => player.id === right.userId)) -
        playerRate(state.players.find((player) => player.id === left.userId));
      if (rateDifference !== 0) return rateDifference;
      const rsvpDifference = new Date(left.rsvpAt).getTime() - new Date(right.rsvpAt).getTime();
      return rsvpDifference !== 0
        ? rsvpDifference
        : (left.userId ?? "").localeCompare(right.userId ?? "");
    })[0];
    const nextHostId = explicit?.userId ?? automatic?.userId ?? null;
    if (nextHostId) match.hostId = nextHostId;
  }

  function revealMockRatings(matchId: string, early = false): void {
    const match = findMatch(matchId);
    if (state.ratingsRevealedAt[matchId]) return;
    if (match.status === 'cancelled' || match.notPlayedAt || match.attendanceUnrecorded ||
        !match.players.some(player => player.checkedInAt != null || player.attendance === 'present' || player.attendance === 'late')) return;
    if (early) {
      const members = state.players.flatMap(player => {
        const member = mockRatingMember(match, state.squads, state.players, player.id);
        return member && hasActiveProfileAccount(player.id) ? [member] : [];
      });
      if (state.now < lineupClosesAt(new Date(match.kickoffAt), match.durationMin, match.endedAt ? new Date(match.endedAt) : null) ||
          !members.length || !members.every(member => state.ratings.some(row => row.matchId === matchId && row.raterId === member.userId && row.raterId !== row.rateeId))) return;
      if (!lateCandidatesHaveBeenSeen(members.map(rater => {
        const given = state.ratings.filter(row => row.matchId === matchId && row.raterId === rater.userId && row.raterId !== row.rateeId);
        return { firstSubmittedAt: Math.min(...given.map(row => {
          const at = Date.parse(row.firstSubmittedAt ?? row.submittedAt ?? '');
          return Number.isFinite(at) ? at : Infinity;
        })),
          candidates: members.map(candidate => {
            const player = match.players.find(player => player.userId === candidate.userId);
            const seen = (state.ratingScreenSeen ?? []).filter(row => row.matchId === matchId && row.userId === rater.userId && candidate.userId !== null && row.candidateUserIds.includes(candidate.userId));
            return { availableAt: Math.max(player?.attendanceVouchedBy?.at ? Date.parse(player.attendanceVouchedBy.at)
              : player?.checkedInAt ? Date.parse(player.checkedInAt) : -Infinity,
              player?.addedAfterFullTimeAt ? Date.parse(player.addedAfterFullTimeAt) : -Infinity),
              offered: showAsRatingCandidateToViewer(rater, candidate, { windowOpen: true,
                // Mock block state is scoped to the current viewer, but the gate checks
                // every rater. Apply those known pairs symmetrically, not to other pairs.
                blocked: [rater.userId, candidate.userId].includes(state.currentUserId) &&
                  [rater.userId, candidate.userId].some(id => id !== state.currentUserId && id !== null &&
                    (blockedUsers.some(block => block.blockedUserId === id) || blockedByUsers.has(id))),
                homeSquadId: match.squad.id, awaySquadId: match.opponentResponse?.status === 'accepted' ? match.awaySquad?.id : null,
                rateeAllowsCrossSquadRatings: state.players.find(row => row.id === candidate.userId)?.allowCrossSquadRatings ?? false }),
              rated: given.some(row => row.rateeId === candidate.userId),
              seenAt: seen.length ? Math.max(...seen.map(row => Date.parse(row.at))) : null };
          }) };
      }))) return;
    } else if (state.now < mockRatingRevealAt(match)) throw new ApiClientError('rsvp_closed', 'Ratings cannot be revealed before the window closes');
    const byUser = new Map<string, Map<string, number>>();
    for (const rating of state.ratings.filter(row => row.matchId === matchId && row.raterId !== row.rateeId)) {
      const received = byUser.get(rating.rateeId) ?? new Map<string, number>();
      received.set(rating.raterId, Math.round(rating.overall)); byUser.set(rating.rateeId, received);
    }
    const audits: Record<string, LatenessRatingAudit> = {};
    for (const [userId, received] of byUser) {
      const player = match.players.find(row => row.userId === userId), scores = [...received.values()];
      audits[userId] = settledArrivalRating({ rawEngineScore: matchRatingMean(scores, DAY_RATING_AVERAGING, 'engine'), averaging: DAY_RATING_AVERAGING,
        raterCount: scores.length, kickoffAt: new Date(match.kickoffAt), checkedInAt: player?.checkedInAt ? new Date(player.checkedInAt) : null,
        attendance: player?.attendance ?? 'unknown', firstCommittedAt: player?.firstCommittedAt ? new Date(player.firstCommittedAt) : null,
        arrangedArrivalAt: player?.arrangedArrivalAt ? new Date(player.arrangedArrivalAt) : null,
        addedAfterFullTimeAt: player?.addedAfterFullTimeAt ? new Date(player.addedAfterFullTimeAt) : null });
    }
    latenessAudits.set(matchId, audits);
    // #378: a deduction is what brings back the Home win-back red dot (moved here from the old
    // inline reveal when #385 made early and scheduled reveals share this helper).
    for (const [userId, audit] of Object.entries(audits)) if (audit.penalty > 0) {
      (state.recruitingDeductions ??= []).push({ userId, matchId, id: createId() });
    }
    state.ratingsRevealedAt[matchId] = state.now.toISOString();
    refreshNotPlayedRatings(matchId);
  }

  return {
    listHistoryRemovals() { return copy(historyRemovals); },
    advanceTo(date) {
      state.now = new Date(date);
    },

    listLatenessAudits(matchId) { return copy(latenessAudits.get(matchId) ?? {}); },
    async revealRatings(matchId, options) { revealMockRatings(matchId, options?.onlyIfEveryoneRated); },

    async listMatches() {
      return copy(
        state.matches.filter((match) => {
          const home = state.squads.find((squad) => squad.id === match.squad.id);
          const player = state.players.find(candidate => candidate.id === state.currentUserId);
          const modeVisible = player?.appMode === "organizing"
            ? match.organizerId === state.currentUserId
            : match.organizerId == null || match.organizerId !== state.currentUserId || match.players.some(candidate =>
                candidate.userId === state.currentUserId && countsAsConfirmed(candidate));
          return Boolean(!match.hiddenFromHistoryAt && home && home.suspendedAt == null && visibleToCurrentUser(match) && modeVisible);
        }).map((match) =>
          summary(detailForCurrentViewer(recompute(
            match, state.players, state.squads, state.currentUserId, state.now, state.ratings,
            state.ratingsRevealedAt, state.resultReportedBy,
          ))),
        ),
      );
    },

    async listCompetitions() {
      return copy(competitions.filter(maySeeCompetition).map(projectedCompetition));
    },

    async getCompetition(competitionId) {
      return competitionDetail(findCompetition(competitionId));
    },

    async createCompetition(input) {
      const parsed = createCompetitionInput.safeParse(input);
      if (!parsed.success) throw new ApiClientError("validation_failed", "Choose valid competition squads");
      refuseObjectionableName(parsed.data.name, "Competition name");
      const selected = parsed.data.squadIds.map(squadId => state.squads.find(squad => squad.id === squadId));
      if (selected.some(squad => !squad || squad.archivedAt !== null || squad.suspendedAt != null)) {
        throw new ApiClientError("validation_failed", "Choose available squads");
      }
      const row: MockCompetition = {
        organizerUserId: state.currentUserId,
        competition: {
          id: createId(), name: parsed.data.name, format: parsed.data.format, status: "inviting",
          entries: selected.map((squad, index) => ({
            squadId: squad!.id, squadName: squad!.name, crest: squad!.crest ?? null,
            seed: index + 1, status: "invited",
          })),
        },
        fixtures: [],
      };
      competitions.push(row);
      return competitionDetail(row);
    },

    async respondCompetitionEntry(competitionId, squadId, input) {
      const parsed = respondCompetitionEntryInput.safeParse(input);
      if (!parsed.success) throw new ApiClientError("validation_failed", "Choose accept or decline");
      const row = findCompetition(competitionId);
      if (row.competition.status === "cancelled") {
        throw new ApiClientError("validation_failed", "Competition invitations are closed");
      }
      const squad = state.squads.find(candidate => candidate.id === squadId);
      const entry = row.competition.entries.find(candidate => candidate.squadId === squadId);
      if (!squad || !entry) throw new ApiClientError("not_found", "Competition entry not found");
      const role = mockSquadRole(squad, state.currentUserId);
      if (!squad.memberIds.includes(state.currentUserId) || (role !== "owner" && role !== "manager")) {
        throw new ApiClientError("forbidden", "Only a squad owner or manager can answer");
      }
      if (entry.status !== "invited") throw new ApiClientError("validation_failed", "This invitation was already answered");
      entry.status = parsed.data.accept ? "accepted" : "declined";
      return competitionDetail(row);
    },

    async scheduleCompetitionRound(competitionId, input) {
      const parsed = scheduleCompetitionRoundInput.safeParse(input);
      if (!parsed.success) throw new ApiClientError("validation_failed", "Choose valid round fixtures");
      const row = findCompetition(competitionId);
      if (row.competition.status === "cancelled") {
        throw new ApiClientError("validation_failed", "A cancelled competition cannot be scheduled");
      }
      if (row.organizerUserId !== state.currentUserId) throw new ApiClientError("forbidden", "Only the organiser can schedule");
      if (row.competition.entries.some(entry => entry.status === "invited")) {
        throw new ApiClientError("validation_failed", "Every squad must answer before scheduling");
      }
      const accepted = row.competition.entries.filter(entry => entry.status === "accepted");
      const pairings = row.competition.format === "league"
        ? roundRobin(accepted.map(entry => entry.squadId)).filter(pairing => pairing.round === parsed.data.round)
        : knockoutBracket(row.competition.entries, row.fixtures).find(round => round.round === parsed.data.round)?.ties
          .filter(tie => tie.home !== null && tie.away !== null && tie.matchId === null)
          .map(tie => ({ homeSquadId: tie.home!.squadId, awaySquadId: tie.away!.squadId })) ?? [];
      if (pairings.length !== parsed.data.fixtures.length) {
        throw new ApiClientError("validation_failed", "Supply one time and venue for every tie");
      }
      pairings.forEach((pairing, index) => {
        const schedule = parsed.data.fixtures[index]!;
        const venue = venueCatalogue.find(candidate => candidate.id === schedule.venueId && !inactiveVenueIds.has(candidate.id));
        const enteredSquadIds = new Set(row.competition.entries.map(entry => entry.squadId));
        if (!venue || (venue.squadId != null && !enteredSquadIds.has(venue.squadId))) {
          throw new ApiClientError("validation_failed", "Choose a valid venue");
        }
        const home = state.squads.find(candidate => candidate.id === pairing.homeSquadId);
        const away = state.squads.find(candidate => candidate.id === pairing.awaySquadId);
        if (!home || !away) throw new ApiClientError("squad_not_found", "Opponent squad not found");
        const matchId = createId();
        const slug = `competition-${matchId}`;
        row.fixtures.push({
          matchId, slug, round: parsed.data.round,
          homeSquadId: pairing.homeSquadId, awaySquadId: pairing.awaySquadId,
          kickoffAt: schedule.kickoffAt, venueName: venue.name, result: null, counted: false,
          tiebreakWinnerSquadId: null,
        });
        state.matches.push(competitionMatch({
          matchId, slug, homeSquadId: pairing.homeSquadId, awaySquadId: pairing.awaySquadId,
          kickoffAt: schedule.kickoffAt, venue, result: null,
        }, row));

      });
      row.competition.status = "scheduled";
      return competitionDetail(row);
    },

    async setCompetitionTiebreak(matchId, input) {
      const parsed = competitionTiebreakInput.safeParse(input);
      if (!parsed.success) throw new ApiClientError("validation_failed", "Choose a valid winner");
      const row = competitions.find(candidate => candidate.fixtures.some(fixture => fixture.matchId === matchId));
      if (!row || !maySeeCompetition(row)) throw new ApiClientError("not_found", "Competition fixture not found");
      if (row.organizerUserId !== state.currentUserId) throw new ApiClientError("forbidden", "Only the organiser can resolve a tie");
      const fixture = row.fixtures.find(candidate => candidate.matchId === matchId)!;
      if (row.competition.format !== "knockout" || !fixture.counted || fixture.result?.outcome !== "draw" ||
        row.competition.status === "cancelled" ||
          (parsed.data.winnerSquadId !== fixture.homeSquadId && parsed.data.winnerSquadId !== fixture.awaySquadId)) {
        throw new ApiClientError("validation_failed", "Choose a squad from a counted knockout draw");
      }
      fixture.tiebreakWinnerSquadId = parsed.data.winnerSquadId;
      return competitionDetail(row);
    },

    async getMatch(matchId, sideSquadId, options) {
      if (options?.ratingScreen) {
        const detail = detailForCurrentViewer(recompute(findVisibleMatch(matchId), state.players, state.squads, state.currentUserId,
          state.now, state.ratings, state.ratingsRevealedAt, state.resultReportedBy), sideSquadId);
        if (detail.viewer.canRate) (state.ratingScreenSeen ??= []).push({ matchId, userId: state.currentUserId,
          at: state.now.toISOString(), candidateUserIds: detail.players.flatMap(player => player.showAsRatingCandidateToViewer && player.userId ? [player.userId] : []) });
        revealMockRatings(matchId, true);
      }
      return detailForCurrentViewer(recompute(
        findVisibleMatch(matchId), state.players, state.squads, state.currentUserId, state.now, state.ratings,
        state.ratingsRevealedAt, state.resultReportedBy,
      ), sideSquadId);
    },

    /**
     * Resolved by slug, with the same visibility rule `getMatch` applies to an id.
     *
     * A slug that does not exist and a draft the viewer does not host both answer
     * `not_found`, which is the same refusal `findMatch` gives and the right one: telling a
     * stranger that a match exists but is not for them is information the poster deliberately
     * withholds.
     */
    async getMatchBySlug(slug, sideSquadId) {
      const match = state.matches.find((candidate) => candidate.slug === slug)
        ?? [...openedCompetitionMatches.values()].find(candidate => candidate.slug === slug)
        ?? openCompetitionFixture(fixture => fixture.slug === slug);
      if (!match) {
        throw new ApiClientError("not_found", "Match not found");
      }
      assertMatchSquadsAvailable(match);
      if (!visibleToCurrentUser(match)) throw new ApiClientError("not_found", "Match not found");
      return detailForCurrentViewer(recompute(match, state.players, state.squads, state.currentUserId,
        state.now, state.ratings, state.ratingsRevealedAt, state.resultReportedBy), sideSquadId);
    },

    async getPublicMatch(slug) {
      return copy(
        publicMatch(
          recompute(findBySlug(slug), state.players, state.squads, state.currentUserId, state.now,
            state.ratings, state.ratingsRevealedAt, state.resultReportedBy),
          state,
          state.currentUserId,
        ),
      );
    },

    async listVenues() { return copy(activeVenues()); },
    async listSquadVenues(squadId) { return squadPitchList(squadId); },
    async removeSquadVenue(squadId, venueId) {
      const squad = pitchMember(squadId);
      const venue = venueCatalogue.find(candidate => candidate.id === venueId && candidate.squadId === squadId);
      if (!venue) throw new ApiClientError('not_found', 'Squad pitch not found');
      if (!canRemoveSquadPitch(state.currentUserId, mockSquadRole(squad, state.currentUserId), squad.createdBy, venueAdders.get(venueId) ?? null)) {
        throw new ApiClientError('forbidden', 'Only the person who added this pitch or a squad owner or manager can remove it');
      }
      inactiveVenueIds.add(venueId);
      return squadPitchList(squadId);
    },

    async createSquadVenue(squadId, input) {
      const parsed = createSquadVenueInput.safeParse(input);
      if (!parsed.success) throw new ApiClientError("validation_failed", "Invalid venue input");
      const squad = pitchMember(squadId);
      if (containsObjectionableName(parsed.data.name)) {
        throw new ApiClientError("name_rejected", "Venue name contains language that is not allowed");
      }
      const nearby = activeVenues().filter(venue => distanceMetres(
        venue.lat, venue.lng, parsed.data.lat, parsed.data.lng,
      ) <= 150);
      if (nearby.length > 0 && parsed.data.confirmNearby !== true) {
        throw new ApiClientError("venue_nearby", "A venue already exists nearby", { nearby: copy(nearby) });
      }
      const venue: Venue = {
        id: createId(), name: parsed.data.name, area: squad.name,
        lat: parsed.data.lat, lng: parsed.data.lng, checkinRadiusM: 200,
        squadId: squad.id, addedByName: squad.name,
        notes: parsed.data.notes ?? null, pitchCount: parsed.data.pitchCount ?? null,
      };
      venueCatalogue.push(venue);
      venueAdders.set(venue.id, state.currentUserId);
      return copy(venue);
    },

    async checkPitchClashes(input) {
      const parsed = pitchClashInput.safeParse(input);
      if (!parsed.success) throw new ApiClientError("validation_failed", "Choose a valid pitch and time");
      const proposedStart = new Date(parsed.data.kickoffAt).getTime();
      const proposedEnd = proposedStart + OPEN_MATCH_CAP_MIN * 60_000;
      const clashes = state.matches.flatMap((match): PitchClash[] => {
        if (match.id === parsed.data.excludeMatchId || match.status === "cancelled" ||
            match.venue.id !== parsed.data.venueId) return [];
        const existingStart = new Date(match.kickoffAt).getTime();
        const existingEnd = existingStart + match.durationMin * 60_000;
        if (existingStart >= proposedEnd || existingEnd <= proposedStart) return [];
        const own = visibleToCurrentUser(match);
        // Same rule as the server: a public squad's fixture may be named, anything else says only
        // that the pitch is taken. Leaving draft is not the same as being public — see
        // `pitch-clash.ts` for the walk-the-venue leak that distinction prevents.
        const homeSquad = state.squads.find((squad) => squad.id === match.squad.id);
        const mayName = own || (match.status !== "draft" && homeSquad?.visibility === "public");
        return [{
          relation: own ? "own" : "other",
          title: mayName ? matchTitle(match) : null,
        }];
      });
      return copy(clashes);
    },

    async createMatch(input) {
      input = { ...input, durationMin: OPEN_MATCH_CAP_MIN };
      const parsed = createMatchInput.safeParse(input);
      if (!parsed.success) throw new ApiClientError("validation_failed", "Invalid match input");
      input = parsed.data;
      if ((input.title && containsObjectionableText(input.title)) ||
          (input.notes && containsObjectionableText(input.notes))) {
        throw new ApiClientError("validation_failed", "Match text contains language that is not allowed");
      }
      refuseObjectionableName(input.opponentName, "Opponent name");
      const host = state.players.find((player) => player.id === state.currentUserId);
      // Resolved against the whole venue catalogue rather than `state.matches[0].venue`.
      // The seeded venues have different check-in radii (120/120/220), so accepting only
      // whichever venue happened to be on the first fixture match meant a host could not
      // call a ball anywhere else — and the create form could not honestly offer a choice.
      const selectedVenue = venueCatalogue.find((venue) => venue.id === input.venueId && !inactiveVenueIds.has(venue.id));
      if (!host || !selectedVenue) {
        throw new ApiClientError("validation_failed", "Unknown venue");
      }

      /**
       * An omitted squad remains valid only for the one-squad case. Once the host has a
       * choice, silently taking the first membership would call the ball in an arbitrary
       * group and notify the wrong people.
      */
      const joinedSquads = state.squads.filter((entry) =>
        entry.archivedAt === null && entry.memberIds.includes(host.id));
      let squad: MockSquad | undefined;
      if (input.squadId === undefined) {
        if (joinedSquads.length === 0) {
          throw new ApiClientError("not_a_squad_member", "Join a squad before calling a ball");
        }
        if (joinedSquads.length > 1) {
          throw new ApiClientError("validation_failed", "Choose which squad is calling this ball");
        }
        squad = joinedSquads[0];
      } else {
        squad = state.squads.find((entry) => entry.id === input.squadId);
        if (!squad) throw new ApiClientError("squad_not_found", "Squad not found");
        if (squad.archivedAt !== null) {
          throw new ApiClientError("squad_archived", "This squad has been archived");
        }
        if (!squad.memberIds.includes(host.id)) {
          throw new ApiClientError("not_a_squad_member", "Join a squad before calling a ball");
        }
      }
      if (!squad) {
        throw new ApiClientError("not_a_squad_member", "Join a squad before calling a ball");
      }
      if (selectedVenue.squadId != null && !joinedSquads.some(entry => entry.id === selectedVenue.squadId)) {
        throw new ApiClientError("validation_failed", "Venue is not available");
      }

      const id = createId();
      const match: MatchDetail = {
        id,
        slug: id.slice(0, 8),
        // The real create endpoint publishes in the same transaction. Keeping the mock
        // aligned prevents UI work from succeeding against an unreachable draft state.
        status: "filling",
        squad: { id: squad.id, name: squad.name, timezone: squad.timezone, crest: squad.crest ?? null },
        hostId: host.id,
        venue: selectedVenue,
        kickoffAt: input.kickoffAt,
        durationMin: input.durationMin,
        minPlayers: input.minPlayers,
        maxPlayers: input.maxPlayers,
        lockedAt: null,
        teamMode: input.teamMode,
        title: input.title,
        notes: input.notes,
        opponentName: input.opponentName ?? null,
        counts: { confirmed: 1, guestsPending: 0, expectedTurnout: null, checkedIn: 0 },
        ratingReceived: null,
        lineup: { revision: 0, generatedAt: null, updatedAt: null, generated: false, isStale: false, teamColours: { a: "green", b: "white" } },
        players: [{
          id: createId(),
          userId: host.id,
          displayName: host.displayName,
          avatarUrl: host.avatarUrl,
          rsvp: "in",
          rsvpAt: state.now.toISOString(),
          firstCommittedAt: state.now.toISOString(), commitment: "before_kickoff",
          source: "app",
          isVerified: true,
          checkedInAt: null,
          attendance: "unknown",
          team: null,
          lineupSlot: null,
          badge: host.badge,
        }],
        roles: input.requiredRoles.map((kind) => ({ kind, isRequired: true, claimedBy: null })),
        viewer: { isHost: true, rsvp: "in", canCheckIn: false, hasCheckedIn: false, canRate: false, hasRatedTeammates: false, attendance: "unknown", ratingsGiven: [] },
      };
      state.matches.push(match);
      return copy(updated(match));
    },

    async createSquadMatch(input) {
      input = { ...input, durationMin: OPEN_MATCH_CAP_MIN };
      if ((input.title && containsObjectionableText(input.title)) ||
          (input.notes && containsObjectionableText(input.notes))) {
        throw new ApiClientError("validation_failed", "Match text contains language that is not allowed");
      }
      const asOrganizer = input.asOrganizer === true;
      if (!asOrganizer && (input.homeMinPlayers === undefined ||
          !squadCreationFitsCapacity(input.homeMinPlayers, input.maxPlayers))) {
        throw new ApiClientError("validation_failed", "Choose a home threshold that leaves capacity for the opponent");
      }
      const host = state.players.find((player) => player.id === state.currentUserId);
      const selectedVenue = venueCatalogue.find((venue) => venue.id === input.venueId && !inactiveVenueIds.has(venue.id));
      const home = state.squads.find((squad) => squad.id === input.homeSquadId);
      const away = state.squads.find((squad) => squad.id === input.awaySquadId);
      if (!host || !selectedVenue) throw new ApiClientError("validation_failed", "Unknown venue");
      if (!home || home.archivedAt !== null || home.suspendedAt != null ||
          (asOrganizer && home.visibility !== "public")) {
        throw new ApiClientError("squad_not_found", "Home squad not found");
      }
      if (asOrganizer && (home.memberIds.includes(host.id) || away?.memberIds.includes(host.id))) {
        throw new ApiClientError("validation_failed", "An organiser cannot belong to either squad in this match");
      }
      if (!asOrganizer && !home.memberIds.includes(host.id)) {
        throw new ApiClientError("not_a_squad_member", "Join the home squad before calling this match");
      }
      if (
        !away || away.id === home.id || away.visibility !== "public" ||
        away.archivedAt !== null || away.suspendedAt != null
      ) {
        throw new ApiClientError("squad_not_found", "Opponent squad not found");
      }

      const id = createId();
      const match: MatchDetail = {
        id,
        slug: id.slice(0, 8),
        status: asOrganizer ? "draft" : "filling",
        squad: { id: home.id, name: home.name, timezone: home.timezone, crest: home.crest ?? null },
        awaySquad: { id: away.id, name: away.name, timezone: away.timezone, crest: away.crest ?? null },
        squadMatchSettings: asOrganizer ? null : {
          homeMinPlayers: input.homeMinPlayers!, awayMinPlayers: null, homeConfirmed: 1, awayConfirmed: 0,
          homeSharesLineup: input.shareLineupWithOpponent ?? true, awaySharesLineup: true, revision: 0,
        },
        organizerId: asOrganizer ? host.id : null,
        homeSquadResponse: asOrganizer ? { status: "pending", respondedAt: null } : null,
        opponentResponse: { status: "pending", respondedAt: null },
        hostId: host.id,
        venue: selectedVenue,
        kickoffAt: input.kickoffAt,
        durationMin: input.durationMin,
        minPlayers: input.homeMinPlayers ?? 2,
        maxPlayers: input.maxPlayers,
        lockedAt: null,
        teamMode: "none",
        title: input.title,
        notes: input.notes,
        counts: { confirmed: asOrganizer ? 0 : 1, guestsPending: 0, expectedTurnout: null, checkedIn: 0 },
        ratingReceived: null,
        lineup: { revision: 0, generatedAt: null, updatedAt: null, generated: false, isStale: false, teamColours: { a: "green", b: "white" } },
        players: asOrganizer ? [] : [{
          id: createId(),
          squadId: home.id,
          userId: host.id,
          displayName: host.displayName,
          avatarUrl: host.avatarUrl,
          rsvp: "in",
          rsvpAt: state.now.toISOString(),
          firstCommittedAt: state.now.toISOString(), commitment: "before_kickoff",
          source: "app",
          isVerified: true,
          checkedInAt: null,
          attendance: "unknown",
          team: null,
          lineupSlot: null,
          badge: host.badge,
        }],
        roles: input.requiredRoles.map((kind) => ({ kind, isRequired: true, claimedBy: null })),
        viewer: { isHost: true, isOrganizer: asOrganizer, canManageMatch: true,
          rsvp: asOrganizer ? null : "in", canCheckIn: false, hasCheckedIn: false,
          canRate: false, hasRatedTeammates: false, attendance: "unknown", ratingsGiven: [] },
      };
      if (asOrganizer) organizerSettings.set(id, {});
      state.matches.push(match);
      return copy(updated(match));
    },

    listVenueNotifications() { return copy(venueNotifications); },
    async updateMatchVenue(matchId, input) {
      const parsed = updateMatchVenueInput.safeParse(input);
      if (!parsed.success) throw new ApiClientError('validation_failed', 'Choose a venue');
      const current = updated(findVisibleMatch(matchId));
      if (!current.viewer.canManageMatch) throw new ApiClientError('not_found', 'Match not found');
      if (!canChangeMatchVenue(current, state.now)) throw new ApiClientError('validation_failed', 'Location can only change before full time');
      if (current.venue.id === parsed.data.venueId) return copy(current);
      const venue = venueCatalogue.find(candidate => candidate.id === parsed.data.venueId);
      if (!venue || (venue.squadId && !state.squads.some(squad => squad.id === venue.squadId &&
        squad.memberIds.includes(state.currentUserId)))) throw new ApiClientError('validation_failed', 'Venue is not available');
      const actor = state.players.find(player => player.id === state.currentUserId);
      const changedAt = new Date(Math.max(state.now.getTime(), Date.parse(current.latestVenueChange?.changedAt ?? '') + 1 || 0));
      const change: VenueChange = { from: { id: current.venue.id, name: current.venue.name },
        to: { id: venue.id, name: venue.name }, actorName: footballDisplayName({
          displayName: actor?.displayName ?? 'Match controller', nickname: actor?.nickname ?? null }), changedAt: changedAt.toISOString() };
      const match = findMatch(matchId);
      match.venue = copy(venue);
      match.latestVenueChange = change;
      match.venueHistory = [...(match.venueHistory ?? []), change];
      (state.organizerTrailEvents ??= []).push({ matchId, kind: 'match.venue_changed', userId: state.currentUserId,
        createdAt: change.changedAt, payload: { from: change.from, to: change.to, actorName: change.actorName } });
      venueNotifications.push({ matchId, change, userIds: [...new Set(match.players.flatMap(player =>
        player.userId && player.userId !== state.currentUserId && player.rsvp !== 'out' ? [player.userId] : []))]
        .filter(id => state.players.some(player => player.id === id && player.matchNotificationsEnabled && player.matchCallsNotificationsEnabled)) });
      return copy(updated(match));
    },

    async updateMatchDetails(matchId, input) {
      const parsed = updateMatchDetailsInput.safeParse(input);
      if (!parsed.success) throw new ApiClientError("validation_failed", "Invalid match details");
      if ((parsed.data.title && containsObjectionableText(parsed.data.title)) ||
          (parsed.data.notes && containsObjectionableText(parsed.data.notes))) {
        throw new ApiClientError("validation_failed", "Match text contains language that is not allowed");
      }
      const match = updated(findVisibleMatch(matchId));
      if (match.viewer.canManageMatch !== true) throw new ApiClientError("not_found", "Match not found");
      match.title = parsed.data.title;
      match.notes = parsed.data.notes;
      return copy(updated(match));
    },

    async searchSquadOpponents(homeSquadId, query) {
      const home = state.squads.find((squad) => squad.id === homeSquadId);
      if (!home?.memberIds.includes(state.currentUserId) || home.archivedAt !== null || home.suspendedAt != null) {
        throw new ApiClientError("not_a_squad_member", "Join this squad before choosing an opponent");
      }
      const needle = query.trim().toLocaleLowerCase();
      if (needle === "") return [];
      if (needle.length > 40) {
        throw new ApiClientError("validation_failed", "Squad search must be 40 characters or fewer");
      }
      return copy(state.squads
        .filter((squad) =>
          squad.id !== homeSquadId && squad.visibility === "public" &&
          squad.archivedAt === null && squad.suspendedAt == null &&
          (squad.name.toLocaleLowerCase().includes(needle) || squad.handle.toLocaleLowerCase().includes(needle)))
        .sort((left, right) => left.name.localeCompare(right.name))
        .slice(0, 20)
        .map((squad) => ({
          id: squad.id,
          name: squad.name,
          handle: squad.handle,
          crest: squad.crest ?? null,
          memberCount: squad.memberIds.length,
        })));
    },

    async suggestSquadOpponents(homeSquadId) {
      const home = state.squads.find((squad) => squad.id === homeSquadId);
      if (!home?.memberIds.includes(state.currentUserId) || home.archivedAt !== null || home.suspendedAt != null) {
        throw new ApiClientError("not_a_squad_member", "Join this squad before choosing an opponent");
      }
      const eligible = state.squads
        .filter((squad) =>
          squad.id !== homeSquadId && squad.visibility === "public" &&
          squad.archivedAt === null && squad.suspendedAt == null)
        .map((squad) => ({
          id: squad.id,
          name: squad.name,
          handle: squad.handle,
          crest: squad.crest ?? null,
          memberCount: squad.memberIds.length,
        }));
      const historyById = new Map<string, SquadOpponentHistory>();
      for (const match of state.matches) {
        if (
          match.opponentResponse?.status !== "accepted" || match.status === "cancelled" ||
          !match.awaySquad ||
          !isPastScheduledEnd(state.now, new Date(match.kickoffAt), match.durationMin)
        ) continue;
        const opponentId = match.squad.id === homeSquadId
          ? match.awaySquad.id
          : match.awaySquad.id === homeSquadId
            ? match.squad.id
            : null;
        if (opponentId === null) continue;
        const latestEndedAt = new Date(
          new Date(match.kickoffAt).getTime() + match.durationMin * 60_000,
        ).toISOString();
        const previous = historyById.get(opponentId);
        historyById.set(opponentId, {
          opponentId,
          latestEndedAt: previous && previous.latestEndedAt > latestEndedAt
            ? previous.latestEndedAt
            : latestEndedAt,
          matchupCount: (previous?.matchupCount ?? 0) + 1,
        });
      }
      return copy(rankSquadOpponentSuggestions(eligible, [...historyById.values()]));
    },

    async matchOffAppOpponentSuggestions(homeSquadId, opponentName) {
      const home = state.squads.find((squad) => squad.id === homeSquadId);
      if (!home?.memberIds.includes(state.currentUserId) || home.archivedAt !== null || home.suspendedAt != null) {
        throw new ApiClientError("not_a_squad_member", "Join this squad before choosing an opponent");
      }
      const eligible = state.squads
        .filter((squad) =>
          squad.id !== homeSquadId && squad.visibility === "public" &&
          squad.archivedAt === null && squad.suspendedAt == null)
        .map((squad) => ({
          id: squad.id,
          name: squad.name,
          handle: squad.handle,
          crest: squad.crest ?? null,
          memberCount: squad.memberIds.length,
        }));
      return copy(matchOffAppOpponentName(eligible, opponentName));
    },

    async acceptSquadMatch(matchId, input = {}) {
      const match = findMatch(matchId);
      assertMatchSquadsAvailable(match);
      const home = state.squads.find((squad) => squad.id === match.squad.id);
      const away = match.awaySquad
        ? state.squads.find((squad) => squad.id === match.awaySquad?.id)
        : undefined;
      const homeRole = home?.memberIds.includes(state.currentUserId)
        ? mockSquadRole(home, state.currentUserId)
        : undefined;
      const awayRole = away?.memberIds.includes(state.currentUserId)
        ? mockSquadRole(away, state.currentUserId)
        : undefined;
      const eligibleSideIds = match.organizerId === state.currentUserId
        ? []
        : match.organizerId == null
        ? (away && (awayRole === "owner" || awayRole === "manager") ? [away.id] : [])
        : [
            ...(home && (homeRole === "owner" || homeRole === "manager") ? [home.id] : []),
            ...(away && (awayRole === "owner" || awayRole === "manager") ? [away.id] : []),
          ];
      if (input.actingSquadId !== undefined && !eligibleSideIds.includes(input.actingSquadId)) {
        throw new ApiClientError("forbidden", "You cannot answer for that squad");
      }
      if (input.actingSquadId === undefined && eligibleSideIds.length > 1) {
        throw new ApiClientError("validation_failed", "Choose which squad is answering");
      }
      const respondingSquadId = input.actingSquadId ?? eligibleSideIds[0];
      if (!away || !respondingSquadId) {
        throw new ApiClientError("forbidden", "A squad owner or manager must do that");
      }
      const isHome = respondingSquadId === home?.id;
      const response = isHome ? match.homeSquadResponse : match.opponentResponse;
      if (response?.status !== "pending") {
        throw new ApiClientError("validation_failed", "This invitation already has a response");
      }
      if (match.status === "cancelled" || new Date(match.kickoffAt) <= state.now) {
        throw new ApiClientError("rsvp_closed", "This invitation is closed");
      }
      if (match.organizerId != null) {
        const settings = organizerSettings.get(match.id) ?? {};
        const minPlayers = input.minPlayers;
        const other = isHome ? settings.away : settings.home;
        if (minPlayers === undefined || (other && !squadAcceptanceFitsCapacity(
          isHome ? minPlayers : other.minPlayers,
          isHome ? other.minPlayers : minPlayers,
          match.maxPlayers,
        ))) {
          throw new ApiClientError("validation_failed", "Choose how many your squad needs before accepting, within the total capacity");
        }
        settings[isHome ? "home" : "away"] = {
          minPlayers,
          sharesLineup: input.shareLineupWithOpponent ?? true,
        };
        organizerSettings.set(match.id, settings);
        if (isHome) match.homeSquadResponse = { status: "accepted", respondedAt: state.now.toISOString() };
        else match.opponentResponse = { status: "accepted", respondedAt: state.now.toISOString() };
        if (settings.home && settings.away) {
          match.squadMatchSettings = {
            homeMinPlayers: settings.home.minPlayers,
            awayMinPlayers: settings.away.minPlayers,
            homeConfirmed: 0, awayConfirmed: 0,
            homeSharesLineup: settings.home.sharesLineup,
            awaySharesLineup: settings.away.sharesLineup,
            revision: 0,
          };
          match.minPlayers = settings.home.minPlayers + settings.away.minPlayers;
          match.status = "filling";
        }
      } else if (match.squadMatchSettings) {
        const homeMinimum = match.squadMatchSettings.homeMinPlayers;
        if (!squadAcceptanceFitsCapacity(homeMinimum, input.awayMinPlayers ?? NaN, match.maxPlayers)) {
          throw new ApiClientError("validation_failed", "Choose how many your squad needs before accepting, within the total capacity");
        }
        match.squadMatchSettings.awayMinPlayers = input.awayMinPlayers ?? null;
        match.squadMatchSettings.awaySharesLineup = input.shareLineupWithOpponent ?? true;
        match.minPlayers = homeMinimum + (input.awayMinPlayers ?? 0);
        match.opponentResponse = { status: "accepted", respondedAt: state.now.toISOString() };
      } else {
        match.opponentResponse = { status: "accepted", respondedAt: state.now.toISOString() };
      }
      recordOrganizerTrailEvent({
        kind: "match.opponent_accepted",
        matchId: match.id,
        userId: state.currentUserId,
        payload: { squadId: respondingSquadId },
      });
      return copy(updated(match));
    },

    async declineSquadMatch(matchId, input = {}) {
      const match = findMatch(matchId);
      assertMatchSquadsAvailable(match);
      const home = state.squads.find((squad) => squad.id === match.squad.id);
      const away = match.awaySquad
        ? state.squads.find((squad) => squad.id === match.awaySquad?.id)
        : undefined;
      const homeRole = home?.memberIds.includes(state.currentUserId)
        ? mockSquadRole(home, state.currentUserId)
        : undefined;
      const awayRole = away?.memberIds.includes(state.currentUserId)
        ? mockSquadRole(away, state.currentUserId)
        : undefined;
      const eligibleSideIds = match.organizerId === state.currentUserId
        ? []
        : match.organizerId == null
        ? (away && (awayRole === "owner" || awayRole === "manager") ? [away.id] : [])
        : [
            ...(home && (homeRole === "owner" || homeRole === "manager") ? [home.id] : []),
            ...(away && (awayRole === "owner" || awayRole === "manager") ? [away.id] : []),
          ];
      if (input.actingSquadId !== undefined && !eligibleSideIds.includes(input.actingSquadId)) {
        throw new ApiClientError("forbidden", "You cannot answer for that squad");
      }
      if (input.actingSquadId === undefined && eligibleSideIds.length > 1) {
        throw new ApiClientError("validation_failed", "Choose which squad is answering");
      }
      const respondingSquadId = input.actingSquadId ?? eligibleSideIds[0];
      if (!away || !respondingSquadId) {
        throw new ApiClientError("forbidden", "A squad owner or manager must do that");
      }
      const isHome = respondingSquadId === home?.id;
      if ((isHome ? match.homeSquadResponse : match.opponentResponse)?.status !== "pending") {
        throw new ApiClientError("validation_failed", "This invitation already has a response");
      }
      if (match.status === "cancelled" || new Date(match.kickoffAt) <= state.now) {
        throw new ApiClientError("rsvp_closed", "This invitation is closed");
      }
      if (isHome) match.homeSquadResponse = { status: "declined", respondedAt: state.now.toISOString() };
      else match.opponentResponse = { status: "declined", respondedAt: state.now.toISOString() };
      if (match.organizerId != null) match.status = "cancelled";
      recordOrganizerTrailEvent({
        kind: "match.opponent_declined",
        matchId: match.id,
        userId: state.currentUserId,
        payload: { squadId: respondingSquadId },
      });
      return copy(updated(match));
    },

    async convertSquadMatch(matchId, input) {
      const match = findMatch(matchId);
      assertMatchSquadsAvailable(match);
      if (match.organizerId != null) {
        throw new ApiClientError("forbidden", "An organiser fixture cannot become an in-squad ball");
      }
      const home = state.squads.find((squad) => squad.id === match.squad.id);
      const role = home?.memberIds.includes(state.currentUserId)
        ? mockSquadRole(home, state.currentUserId)
        : undefined;
      const controlsHome = match.hostId === state.currentUserId || role === "owner" || role === "manager";
      if (!controlsHome) throw new ApiClientError("forbidden", "A home controller must do that");
      if (
        !match.awaySquad || match.opponentResponse?.status === "accepted" ||
        match.lockedAt !== null
      ) {
        throw new ApiClientError("validation_failed", "An accepted or locked match cannot be converted");
      }
      if (match.status === "cancelled" || new Date(match.kickoffAt) <= state.now) {
        throw new ApiClientError("rsvp_closed", "This match can no longer be converted");
      }
      const awayId = match.awaySquad.id;
      match.players = match.players
        .filter((player) => player.squadId !== awayId)
        .map((player) => ({ ...player, squadId: null }));
      match.awaySquad = null;
      match.squadMatchSettings = null;
      match.lineup.sideSources = null;
      match.opponentResponse = null;
      match.teamMode = input.teamMode;
      return copy(updated(match));
    },

    async offerOrganizer(matchId, input) {
      const parsed = offerOrganizerInput.safeParse(input);
      if (!parsed.success) throw new ApiClientError("validation_failed", "Choose a valid organiser");
      input = parsed.data;
      const match = findMatch(matchId);
      assertOrganizerHandoverSquadsAvailable(match);
      const home = state.squads.find((squad) => squad.id === match.squad.id);
      const role = home?.memberIds.includes(state.currentUserId)
        ? mockSquadRole(home, state.currentUserId) : undefined;
      if (!match.awaySquad || (role !== "owner" && role !== "manager")) {
        throw new ApiClientError("forbidden", "A home owner or manager must offer the organiser role");
      }
      const pendingOffer = organizerOffers[match.id];
      if (match.status === "cancelled" || match.organizerId != null ||
          (pendingOffer !== undefined && organizerCandidateAvailable(pendingOffer)) ||
          (match.result?.revision ?? 0) > 0) {
        throw new ApiClientError("validation_failed", "This match cannot receive an organiser offer");
      }
      const candidate = state.players.find((player) => player.id === input.organizerId);
      const isMember = state.squads.some((squad) =>
        (squad.id === match.squad.id || squad.id === match.awaySquad?.id) && squad.memberIds.includes(input.organizerId));
      if (!candidate || !organizerCandidateAvailable(input.organizerId) || isMember ||
          blockedByUsers.has(input.organizerId) || blockedUsers.some((block) => block.blockedUserId === input.organizerId)) {
        throw new ApiClientError("validation_failed", "Choose an eligible person outside both squads");
      }
      organizerOffers[match.id] = input.organizerId;
      const result = updated(match);
      result.viewer.canOfferOrganizer = false;
      return copy(result);
    },

    async acceptOrganizerOffer(matchId) {
      const match = findMatch(matchId);
      assertOrganizerHandoverSquadsAvailable(match);
      if (organizerOffers[match.id] !== state.currentUserId || match.organizerId != null ||
          match.status === "cancelled" || (match.result?.revision ?? 0) > 0 || !match.awaySquad) {
        throw new ApiClientError("forbidden", "This organiser offer is not available");
      }
      if (!organizerCandidateAvailable(state.currentUserId)) {
        throw new ApiClientError("validation_failed", "This organiser offer is no longer available");
      }
      if (state.squads.some((squad) =>
        (squad.id === match.squad.id || squad.id === match.awaySquad?.id) && squad.memberIds.includes(state.currentUserId))) {
        throw new ApiClientError("validation_failed", "An organiser cannot belong to either squad in this match");
      }
      match.organizerId = state.currentUserId;
      match.homeSquadResponse = { status: "accepted", respondedAt: state.now.toISOString() };
      delete organizerOffers[match.id];
      return copy(updated(match));
    },

    async stepDownOrganizer(matchId) {
      const match = findMatch(matchId);
      assertOrganizerHandoverSquadsAvailable(match);
      if (match.organizerId !== state.currentUserId) {
        throw new ApiClientError("forbidden", "Only the organiser can step down");
      }
      if (match.status === "cancelled" || (match.result?.revision ?? 0) > 0) {
        throw new ApiClientError("validation_failed", "An organiser cannot step down after cancellation or a result");
      }
      match.organizerId = null;
      match.homeSquadResponse = null;
      if (match.status === "draft") match.status = "filling";
      delete organizerOffers[match.id];
      return copy(updated(match));
    },

    async reportMatchResult(matchId, input) {
      const parsed = reportMatchResultInput.safeParse(input);
      if (!parsed.success) throw new ApiClientError("validation_failed", "Choose an outcome or a valid 0-99 score");
      const resultInput = parsed.data;
      const match = findMatch(matchId);
      const homeOnly = mockHomeOnlyResult(match);
      if (!homeOnly && (!match.awaySquad || match.opponentResponse?.status !== "accepted" ||
          (match.organizerId != null && match.homeSquadResponse?.status !== "accepted") ||
          match.status === "cancelled")) {
        throw new ApiClientError("validation_failed", "Only an accepted squad match can have a result");
      }
      const home = state.squads.find((squad) => squad.id === match.squad.id);
      const away = state.squads.find((squad) => squad.id === match.awaySquad?.id);
      if (!home || home.archivedAt !== null || home.suspendedAt != null ||
          (!homeOnly && (!away || away.archivedAt !== null || away.suspendedAt != null))) {
        throw new ApiClientError("not_found", "Match not found");
      }
      const revision = match.result?.revision ?? 0;
      if (revision !== resultInput.expectedRevision) {
        throw new ApiClientError("lineup_conflict", "The match result changed. Refresh before reporting again.");
      }
      const role = home?.memberIds.includes(state.currentUserId)
        ? mockSquadRole(home, state.currentUserId)
        : undefined;
      const controlsHome = match.hostId === state.currentUserId || role === "owner" || role === "manager";
      const organizerUserId = match.organizerId ?? null;
      if (!canReportMatchResult({ organizerUserId }, state.currentUserId, { controlsHome })) {
        throw new ApiClientError("forbidden", organizerUserId === null
          ? "Only a home squad controller can report this result"
          : "Only the match organiser can report this result");
      }
      const endsAt = mockMatchEndsAt(match);
      const reportClosesAt = new Date(endsAt.getTime() + RESULT_WINDOW_MS);
      if (state.now < endsAt) {
        throw new ApiClientError("validation_failed", "The result can be reported after the final whistle");
      }
      if (state.now >= reportClosesAt) {
        throw new ApiClientError("validation_failed", "The result reporting window has closed");
      }
      const homeScore = resultInput.kind === "score" ? resultInput.homeScore : null;
      const awayScore = resultInput.kind === "score" ? resultInput.awayScore : null;
      const forfeitedSide = resultInput.kind === "forfeit" ? resultInput.forfeitedSide : null;
      const outcome = resultInput.kind === "outcome" ? resultInput.outcome
        : resultInput.kind === "forfeit"
          ? resultInput.forfeitedSide === "home" ? "away_win"
            : resultInput.forfeitedSide === "away" ? "home_win" : null
          : resultInput.homeScore > resultInput.awayScore ? "home_win"
            : resultInput.homeScore < resultInput.awayScore ? "away_win" : "draw";
      match.result = {
        status: match.result?.status === "disputed" ? "disputed" : "pending",
        reportClosesAt: reportClosesAt.toISOString(),
        revision: revision + 1,
        outcome,
        forfeitedSide,
        homeScore,
        awayScore,
        reportedAt: state.now.toISOString(),
        // Home-only results are final at once: there is no other squad to dispute them.
        challengeClosesAt: (homeOnly ? state.now : new Date(state.now.getTime() + RESULT_CHALLENGE_MS)).toISOString(),
        disputedBySide: match.result?.status === "disputed" ? match.result.disputedBySide : null,
        disputeWindowOpen: false,
        forfeitSuggestedFor: match.result?.forfeitSuggestedFor ?? [],
      };
      (state.resultReportedBy ??= {})[match.id] = state.currentUserId;
      recordOrganizerTrailEvent({
        kind: revision === 0 ? "match.result_reported" : "match.result_corrected",
        matchId: match.id,
        userId: state.currentUserId,
        payload: { representedSide: organizerUserId === null ? "home" : "organizer" },
      });
      return copy(updated(match));
    },

    async disputeMatchResult(matchId, input) {
      const parsed = reviseMatchResultInput.safeParse(input);
      if (!parsed.success) throw new ApiClientError("validation_failed", "Refresh the result and try again");
      const match = findMatch(matchId);
      if (!match.awaySquad || match.opponentResponse?.status !== "accepted" ||
          (match.organizerId != null && match.homeSquadResponse?.status !== "accepted") ||
          match.status === "cancelled") {
        throw new ApiClientError("validation_failed", "Only an accepted squad match can have a disputed result");
      }
      const home = state.squads.find((squad) => squad.id === match.squad.id);
      const away = state.squads.find((squad) => squad.id === match.awaySquad?.id);
      if (!home || !away || home.archivedAt !== null || away.archivedAt !== null ||
          home.suspendedAt != null || away.suspendedAt != null) {
        throw new ApiClientError("not_found", "Match not found");
      }
      const result = mockResult(match, state.now);
      if (!result || result.revision !== parsed.data.expectedRevision) {
        throw new ApiClientError("lineup_conflict", "The match result changed. Refresh before disputing it.");
      }
      const homeRole = home.memberIds.includes(state.currentUserId)
        ? mockSquadRole(home, state.currentUserId)
        : undefined;
      const awayRole = away.memberIds.includes(state.currentUserId)
        ? mockSquadRole(away, state.currentUserId)
        : undefined;
      const organizerUserId = match.organizerId ?? null;
      const controlsHome = homeRole === "owner" || homeRole === "manager";
      const controlsAway = awayRole === "owner" || awayRole === "manager";
      if (!canChallengeMatchResult({
        organizerUserId,
        resultReportedBy: state.resultReportedBy?.[match.id] ?? null,
      }, {
        controlsHome,
        controlsAway,
      })) {
        throw new ApiClientError("forbidden", "Only an eligible squad controller can dispute this result");
      }
      if (result.revision === 0 || result.challengeClosesAt === null || state.now >= new Date(result.challengeClosesAt)) {
        throw new ApiClientError("validation_failed", "The result challenge window has closed");
      }
      if (result.status === "disputed") {
        throw new ApiClientError("validation_failed", "This result is already disputed");
      }
      const eligible = [
        ...(controlsHome ? [{ id: home.id, side: "home" as const }] : []),
        ...(controlsAway ? [{ id: away.id, side: "away" as const }] : []),
      ].filter(candidate => organizerUserId !== null || candidate.side === "away");
      const represented = parsed.data.actingSquadId === undefined
        ? eligible.length === 1 ? eligible[0] : undefined
        : eligible.find(candidate => candidate.id === parsed.data.actingSquadId);
      if (!represented) {
        if (parsed.data.actingSquadId === undefined && eligible.length > 1) {
          throw new ApiClientError("validation_failed", "Choose which squad is raising this dispute");
        }
        throw new ApiClientError("forbidden", "You do not control the selected squad");
      }
      match.result = { ...result, status: "disputed", revision: result.revision + 1,
        disputedBySide: represented.side };
      recordOrganizerTrailEvent({
        kind: "match.result_disputed",
        matchId: match.id,
        userId: state.currentUserId,
        payload: { representedSide: represented.side },
      });
      return copy(updated(match));
    },

    async withdrawMatchResultDispute(matchId, input) {
      const parsed = reviseMatchResultInput.safeParse(input);
      if (!parsed.success) throw new ApiClientError("validation_failed", "Refresh the result and try again");
      const match = findMatch(matchId);
      if (!match.awaySquad || match.opponentResponse?.status !== "accepted" ||
          (match.organizerId != null && match.homeSquadResponse?.status !== "accepted") ||
          match.status === "cancelled") {
        throw new ApiClientError("validation_failed", "Only an accepted squad match can have a disputed result");
      }
      const home = state.squads.find((squad) => squad.id === match.squad.id);
      const away = state.squads.find((squad) => squad.id === match.awaySquad?.id);
      if (!home || !away || home.archivedAt !== null || away.archivedAt !== null ||
          home.suspendedAt != null || away.suspendedAt != null) {
        throw new ApiClientError("not_found", "Match not found");
      }
      const result = mockResult(match, state.now);
      if (!result || result.revision !== parsed.data.expectedRevision) {
        throw new ApiClientError("lineup_conflict", "The match result changed. Refresh before withdrawing the dispute.");
      }
      const homeRole = home.memberIds.includes(state.currentUserId)
        ? mockSquadRole(home, state.currentUserId)
        : undefined;
      const awayRole = away.memberIds.includes(state.currentUserId)
        ? mockSquadRole(away, state.currentUserId)
        : undefined;
      const organizerUserId = match.organizerId ?? null;
      const controlsHome = homeRole === "owner" || homeRole === "manager";
      const controlsAway = awayRole === "owner" || awayRole === "manager";
      if (!canChallengeMatchResult({
        organizerUserId,
        resultReportedBy: state.resultReportedBy?.[match.id] ?? null,
      }, {
        controlsHome,
        controlsAway,
      })) {
        throw new ApiClientError("forbidden", "Only an eligible squad controller can withdraw this dispute");
      }
      if (result.status !== "disputed") {
        throw new ApiClientError("validation_failed", "This result is not disputed");
      }
      if (result.challengeClosesAt === null || state.now >= new Date(result.challengeClosesAt)) {
        throw new ApiClientError("validation_failed", "The result challenge window has closed");
      }
      const eligible = [
        ...(controlsHome ? [{ id: home.id, side: "home" as const }] : []),
        ...(controlsAway ? [{ id: away.id, side: "away" as const }] : []),
      ].filter(candidate => organizerUserId !== null || candidate.side === "away");
      const represented = parsed.data.actingSquadId === undefined
        ? eligible.length === 1 ? eligible[0] : undefined
        : eligible.find(candidate => candidate.id === parsed.data.actingSquadId);
      if (!represented) {
        if (parsed.data.actingSquadId === undefined && eligible.length > 1) {
          throw new ApiClientError("validation_failed", "Choose which squad is withdrawing this dispute");
        }
        throw new ApiClientError("forbidden", "You do not control the selected squad");
      }
      if (represented.side !== result.disputedBySide) {
        throw new ApiClientError("forbidden", "Only the squad that raised this dispute can withdraw it");
      }
      match.result = { ...result, status: "pending", revision: result.revision + 1,
        disputedBySide: null };
      return copy(updated(match));
    },

    /**
     * CB-22's catalogued mock/server disagreement, closed — and it was **two** drifts in
     * opposite directions, not the one on the board.
     *
     * The list here was `["live", "completed", "settled"]`, against `decideRsvp`, which
     * refuses an unpublished match, a cancelled one, and anything past `matchEndsAt`:
     *
     *   - **`live` was refused and the server allows it.** This is the catalogued one. It
     *     is also the one that matters most: dropping out stays possible right up to the
     *     end precisely so somebody realising at kickoff that they cannot make it can free
     *     their place instead of going silent, which reads as a no-show. CV-34 fixed the
     *     same mistake on the web screen; the mock every screen is developed against still
     *     had it, so a control that is correct against production threw here.
     *   - **`draft` was allowed and the server refuses it.** Nobody catalogued this one. It
     *     is the mirror image and the more dangerous direction: the mock accepted an RSVP
     *     that production rejects, so a screen could be built, demoed and reviewed against
     *     behaviour that does not exist.
     *
     * Both are now the shared predicate, so this cannot drift again. `cancelled` keeps its
     * own branch above it to preserve the distinct `match_cancelled` code, which is what
     * `decideRsvp` returns for that case and `rsvp_closed` for the other three.
     */
    async setRsvp(matchId, input) {
      const match = findMatch(matchId);
      if (match.organizerId === state.currentUserId) {
        throw new ApiClientError("forbidden", "The organiser cannot join the match roster");
      }
      if (match.status === "cancelled") {
        throw new ApiClientError("match_cancelled", "This match was cancelled");
      }
      if (!acceptsMatchActions(match.status)) {
        throw new ApiClientError("rsvp_closed", "RSVPs are closed");
      }

      let rosterPlayer = currentRosterPlayer(match);
      const kickoff = new Date(match.kickoffAt);
      const eta = input.arrangedArrivalAt === undefined ? rosterPlayer?.arrangedArrivalAt ?? null : input.arrangedArrivalAt;
      if (input.arrangedArrivalAt != null && (input.rsvp !== "in" || !validArrangedArrival(kickoff, state.now, new Date(input.arrangedArrivalAt)))) throw new ApiClientError("validation_failed", "Declare a valid arrival at least 30 minutes before kickoff");
      if (input.arrangedArrivalAt === null && rosterPlayer?.arrangedArrivalAt && state.now.getTime() > kickoff.getTime() - 30 * 60_000) throw new ApiClientError("validation_failed", "The arranged arrival is fixed 30 minutes before kickoff");
      const firstCommittedAt = resetsArrivalCommitment(input.rsvp, kickoff, state.now) ? null
        : rosterPlayer?.firstCommittedAt ?? (rsvpCountsAsConfirmed(input.rsvp) && (!rosterPlayer || rosterPlayer.commitment !== undefined || state.now < kickoff) ? state.now.toISOString() : null);
      if (rosterPlayer?.squadId && input.squadId && rosterPlayer.squadId !== input.squadId) {
        throw new ApiClientError("validation_failed", "An existing roster side cannot be changed");
      }
      const availableSides = rosterPlayer?.squadId &&
        (countsAsConfirmed(rosterPlayer) || !rsvpCountsAsConfirmed(input.rsvp))
        ? [rosterPlayer.squadId]
        : memberSideIds(match, state.currentUserId);
      if (match.hostId === state.currentUserId && !availableSides.includes(match.squad.id)) {
        availableSides.push(match.squad.id);
      }
      const rosterSquadId = resolveRosterSide(
        match,
        rosterPlayer?.squadId ?? input.squadId,
        availableSides,
        "not_found",
      );
      if (!rosterPlayer) {
        const player = state.players.find((candidate) => candidate.id === state.currentUserId);
        if (!player) {
          throw new ApiClientError("unauthorized", "No signed-in player");
        }
        rosterPlayer = {
          id: createId(),
          userId: player.id,
          displayName: footballDisplayName(player),
          avatarUrl: player.avatarUrl,
          rsvp: input.rsvp,
          rsvpAt: state.now.toISOString(),
          firstCommittedAt, commitment: arrivalCommitment({ firstCommittedAt }, kickoff),
          source: "app",
          isVerified: true,
          squadId: rosterSquadId,
          checkedInAt: null,
          attendance: "unknown",
          team: null,
          lineupSlot: null,
          badge: player.badge,
        };
        match.players.push(rosterPlayer);
      } else {
        rosterPlayer.rsvp = input.rsvp;
        rosterPlayer.rsvpAt = state.now.toISOString();
        if (rosterPlayer.squadId == null && rosterSquadId !== null) {
          rosterPlayer.squadId = rosterSquadId;
        }
      }
      rosterPlayer.firstCommittedAt = firstCommittedAt;
      if (rosterPlayer.commitment !== undefined || firstCommittedAt !== null || resetsArrivalCommitment(input.rsvp, kickoff, state.now))
        rosterPlayer.commitment = arrivalCommitment({ firstCommittedAt }, kickoff);
      rosterPlayer.arrangedArrivalAt = input.rsvp === "in" ? eta : null;
      if (firstCommittedAt && new Date(firstCommittedAt) >= kickoff && input.rsvp === "in" && !rosterPlayer.checkedInAt) {
        rosterPlayer.checkedInAt = state.now.toISOString(); rosterPlayer.attendance = "present";
      }
      if (comingLater(rosterPlayer)) { rosterPlayer.team = null; rosterPlayer.lineupSlot = null; }
      if (input.rsvp === "out" && match.hostId === state.currentUserId) passHost(match, null);
      return updated(absorbLegacyWaitlist(match));
    },

    async remindSquad(matchId, input = {}): Promise<SquadReminderResult> {
      const match = findMatch(matchId);
      const controlled = reachSideIds(match);
      const hasRequestedSide = input.squadId !== undefined && input.squadId !== null;
      const squadId = hasRequestedSide
        ? controlled.includes(input.squadId!) ? input.squadId! : null
        : controlled[0] ?? null;
      if (!squadId) {
        throw new ApiClientError("forbidden", "Only the caller or a squad owner or admin can remind this squad");
      }
      if (!acceptsMatchActions(match.status)) {
        throw new ApiClientError("rsvp_closed", "Squad reminders are closed");
      }
      // One cooldown per side, as on the server: the opposite side keeps its own.
      const key = `${match.id}:${squadId}`;
      const previous = squadReminderSentAt.get(key);
      const nextAllowed = previous ? new Date(previous.getTime() + 30 * 60_000) : null;
      if (nextAllowed && nextAllowed > state.now) {
        throw new ApiClientError("rate_limited", `This squad can be reminded again at ${nextAllowed.toISOString()}`);
      }
      squadReminderSentAt.set(key, new Date(state.now));
      return { nextAvailableAt: new Date(state.now.getTime() + 30 * 60_000).toISOString() };
    },

    async pingSquadMember(matchId, input): Promise<SquadReminderResult> {
      const match = findMatch(matchId);
      const controlled = reachSideIds(match);
      if (!controlled.includes(input.squadId)) {
        throw new ApiClientError("forbidden", "Only the caller or a squad owner or admin can ping this squad");
      }
      if (!acceptsMatchActions(match.status)) {
        throw new ApiClientError("rsvp_closed", "Player pings are closed");
      }
      const target = state.players.find((player) => player.id === input.userId);
      const answered = match.players.some((player) => player.userId === input.userId);
      const blocked = blockedUsers.some((block) => block.blockedUserId === input.userId) ||
        blockedByUsers.has(input.userId);
      if (input.userId === state.currentUserId || !target ||
          !memberSideIds(match, input.userId).includes(input.squadId) || answered || blocked ||
          target.matchNotificationsEnabled === false || target.squadReachNotificationsEnabled === false ||
          target.appMode === "organizing" ||
          target.suspendedAt != null || state.deletedUserIds.includes(input.userId)) {
        throw new ApiClientError("validation_failed", "This player cannot be pinged for this match");
      }
      const key = `${match.id}:${input.userId}`;
      const previous = playerPingSentAt.get(key);
      const nextAllowed = previous ? new Date(previous.getTime() + 30 * 60_000) : null;
      if (nextAllowed && nextAllowed > state.now) {
        throw new ApiClientError("rate_limited", `This player can be pinged again at ${nextAllowed.toISOString()}`);
      }
      playerPingSentAt.set(key, new Date(state.now));
      return { nextAvailableAt: new Date(state.now.getTime() + 30 * 60_000).toISOString() };
    },

    async transferHost(matchId, input) {
      const match = findMatch(matchId);
      if (!canInitiateHostTransfer(match)) {
        throw new ApiClientError("forbidden", "Only the current host or a home controller can transfer this match");
      }
      if (match.status === "cancelled") {
        throw new ApiClientError("match_cancelled", "This match was cancelled");
      }
      if (!acceptsMatchActions(match.status) ||
          isPastScheduledEnd(state.now, new Date(match.kickoffAt), match.durationMin, match.endedAt ? new Date(match.endedAt) : null)) {
        throw new ApiClientError("rsvp_closed", "RSVPs are closed");
      }
      const currentHostId = match.hostId;
      const rosterPlayer = match.players.find((player) => player.userId === currentHostId);
      const rosterSquadId = resolveRosterSide(match, rosterPlayer?.squadId ?? undefined,
        rosterPlayer?.squadId ? [rosterPlayer.squadId]
          : [...new Set([...memberSideIds(match, currentHostId), match.squad.id])], "not_found");
      if (rosterPlayer) {
        rosterPlayer.rsvp = "out";
        rosterPlayer.rsvpAt = state.now.toISOString();
        if (rosterPlayer.squadId == null && rosterSquadId !== null) rosterPlayer.squadId = rosterSquadId;
      } else {
        const player = state.players.find((candidate) => candidate.id === currentHostId);
        if (!player) throw new ApiClientError("unauthorized", "No current host player");
        match.players.push({
          id: createId(), userId: currentHostId, displayName: footballDisplayName(player),
          avatarUrl: player.avatarUrl, rsvp: "out", rsvpAt: state.now.toISOString(),
          firstCommittedAt: state.now.toISOString(), commitment: "before_kickoff",
          source: "app", isVerified: true, squadId: rosterSquadId, checkedInAt: null,
          attendance: "unknown", team: null, lineupSlot: null, badge: player.badge,
        });
      }
      for (const role of match.roles) {
        if (role.claimedBy?.id === currentHostId) role.claimedBy = null;
      }
      passHost(match, input.nomineeId);
      return updated(match);
    },

    async generateLineup(matchId, input) {
      const match = findMatch(matchId);
      const sideSquadId = match.squadMatchSettings
        ? contextForCurrentViewer(match, "write").viewerSquadId ?? undefined
        : undefined;
      if (match.squadMatchSettings && sideSquadId === undefined) {
        throw new ApiClientError("forbidden", "Choose the squad side you represent");
      }
      assertLineupWriteAllowed(match, sideSquadId);
      if (input.expectedRevision !== match.lineup.revision) {
        throw new ApiClientError("lineup_conflict", "The lineup changed. Refresh before generating");
      }
      const generationMatch = sideSquadId === undefined
        ? match
        : { ...match, players: match.players.filter((player) => player.squadId === sideSquadId) };
      const assignments = generatedLineup(generationMatch);
      validateCompleteLineup(generationMatch, { expectedRevision: match.lineup.revision, assignments });
      recordLineupNotification(match, assignments, sideSquadId);
      return storeLineup(match, assignments, true, undefined, sideSquadId);
    },

    async saveLineup(matchId, input) {
      const match = findMatch(matchId);
      const sideSquadId = match.squadMatchSettings
        ? contextForCurrentViewer(match, "write").viewerSquadId ?? undefined
        : undefined;
      if (match.squadMatchSettings && sideSquadId === undefined) {
        throw new ApiClientError("forbidden", "Choose the squad side you represent");
      }
      assertLineupWriteAllowed(match, sideSquadId);
      if (input.expectedRevision !== match.lineup.revision) {
        throw new ApiClientError("lineup_conflict", "The lineup changed. Refresh before saving");
      }
      validateCompleteLineup(match, input);
      const assignments = sideSquadId === undefined ? input.assignments
        : input.assignments.filter((assignment) => match.players.some((player) =>
            player.id === assignment.playerId && player.squadId === sideSquadId));
      if (sideSquadId !== undefined) {
        for (const player of eligibleLineupPlayers(match).filter((row) => row.squadId !== sideSquadId)) {
          const proposed = input.assignments.find((assignment) => assignment.playerId === player.id);
          const assigned = player.team !== null && player.lineupSlot !== null;
          if (proposed !== undefined && (!assigned ||
            proposed.team !== player.team || proposed.slot.position !== player.lineupSlot?.position ||
            proposed.slot.ordinal !== player.lineupSlot?.ordinal)) {
            throw new ApiClientError("lineup_conflict", "The opposing lineup changed. Refresh before saving");
          }
        }
        if (input.teamColours && (sideSquadId === match.squad.id
          ? input.teamColours.b !== match.lineup.teamColours.b
          : input.teamColours.a !== match.lineup.teamColours.a)) {
          throw new ApiClientError("lineup_conflict", "The opposing team colour changed. Refresh before saving");
        }
      }
      recordLineupNotification(match, assignments, sideSquadId);
      return storeLineup(match, assignments, false, input.teamColours, sideSquadId);
    },

    async generateSideLineup(matchId, input) {
      return writeSideLineup(matchId, input, true);
    },
    async updateAccountLineupView(input) {
      const parsed = updateAccountLineupViewInput.safeParse(input);
      if (!parsed.success) throw new ApiClientError("validation_failed", "Choose Both or Only ours with the current revision");
      const account = state.players.find(player => player.id === state.currentUserId);
      if (!account) throw new ApiClientError("not_found", "Player profile not found");
      if ((account.lineupViewRevision ?? 0) !== input.expectedPreferenceRevision) {
        throw new ApiClientError("lineup_conflict", "Your view choice changed. Refresh before saving");
      }
      if ((account.lineupViewMode ?? "both") !== input.mode) {
        account.lineupViewMode = input.mode;
        account.lineupViewRevision = (account.lineupViewRevision ?? 0) + 1;
      }
      return privateProfileForCurrentViewer();
    },
    async updateMatchLineupView(matchId, input) {
      const parsed = updateMatchLineupViewInput.safeParse(input);
      if (!parsed.success) throw new ApiClientError("validation_failed", "Choose a lineup view with the current revision");
      const match = findMatch(matchId);
      assertMatchSquadsAvailable(match);
      if (!match.squadMatchSettings) throw new ApiClientError("forbidden", "This match uses the legacy lineup view");
      contextForCurrentViewer(match, "preference", input.sideSquadId);
      const account = state.players.find(player => player.id === state.currentUserId);
      if (!account) throw new ApiClientError("not_found", "Player profile not found");
      if ((account.lineupViewRevision ?? 0) !== input.expectedPreferenceRevision) {
        throw new ApiClientError("lineup_conflict", "Your view choice changed. Refresh before saving");
      }
      const rows = state.lineupPreferences ??= [];
      const index = rows.findIndex(row => row.userId === state.currentUserId && row.matchId === matchId && row.squadId === input.sideSquadId);
      if ((rows[index]?.mode ?? null) !== input.mode) {
        if (input.mode === null) rows.splice(index, 1);
        else if (index >= 0) rows[index] = { userId: state.currentUserId, matchId, squadId: input.sideSquadId, mode: input.mode };
        else rows.push({ userId: state.currentUserId, matchId, squadId: input.sideSquadId, mode: input.mode });
        account.lineupViewRevision = (account.lineupViewRevision ?? 0) + 1;
      }
      return detailForCurrentViewer(recompute(match, state.players, state.squads, state.currentUserId,
        state.now, state.ratings, state.ratingsRevealedAt, state.resultReportedBy), input.sideSquadId);
    },
    async saveSideLineup(matchId, input) {
      return writeSideLineup(matchId, input, false);
    },
    async updateSideSharing(matchId, input) {
      const match = findMatch(matchId);
      assertMatchSquadsAvailable(match);
      if (!match.squadMatchSettings) throw new ApiClientError("forbidden", "This match uses legacy shared lineups");
      contextForCurrentViewer(match, "write", input.sideSquadId);
      if (match.status === "cancelled") throw new ApiClientError("match_cancelled", "This match was cancelled");
      if (isPastScheduledEnd(state.now, new Date(match.kickoffAt), match.durationMin, match.endedAt ? new Date(match.endedAt) : null)) {
        throw new ApiClientError("rsvp_closed", "Sharing closes when the match ends");
      }
      if (input.expectedSettingsRevision !== match.squadMatchSettings.revision) {
        throw new ApiClientError("lineup_conflict", "Sharing changed. Refresh before saving");
      }
      const key = input.sideSquadId === match.squad.id ? "homeSharesLineup" : "awaySharesLineup";
      if (match.squadMatchSettings[key] !== input.shareLineupWithOpponent) {
        match.squadMatchSettings[key] = input.shareLineupWithOpponent;
        match.squadMatchSettings.revision++;
      }
      return detailForCurrentViewer(recompute(match, state.players, state.squads, state.currentUserId,
        state.now, state.ratings, state.ratingsRevealedAt, state.resultReportedBy), input.sideSquadId);
    },

    async cancelMatch(matchId, input = {}) {
      const match = findMatch(matchId);
      assertMatchSquadsAvailable(match);
      if (!controlsMatch(match)) {
        throw new ApiClientError("forbidden", "Only a match controller can cancel this match");
      }
      if (match.status === "cancelled") {
        // Idempotent rather than an error: the host tapping twice on a slow connection
        // has got what they wanted, and failing the second tap would say otherwise.
        // Matches the server, which returns early on `cancelledAt` before its own guards.
        return detailForCurrentViewer(match);
      }
      const home = state.squads.find((squad) => squad.id === match.squad.id);
      const away = match.awaySquad
        ? state.squads.find((squad) => squad.id === match.awaySquad?.id)
        : undefined;
      const homeRole = home?.memberIds.includes(state.currentUserId)
        ? mockSquadRole(home, state.currentUserId)
        : undefined;
      const awayRole = away?.memberIds.includes(state.currentUserId)
        ? mockSquadRole(away, state.currentUserId)
        : undefined;
      const isOrganizer = match.organizerId === state.currentUserId;
      const controlsHome = match.organizerId == null && match.hostId === state.currentUserId ||
        homeRole === "owner" || homeRole === "manager";
      const controlsAway = match.opponentResponse?.status === "accepted" &&
        (awayRole === "owner" || awayRole === "manager");
      const controlledSideIds = [
        ...(controlsHome ? [match.squad.id] : []),
        ...(controlsAway && match.awaySquad ? [match.awaySquad.id] : []),
      ];
      if (input.actingSquadId !== undefined &&
          (isOrganizer || !controlledSideIds.includes(input.actingSquadId))) {
        throw new ApiClientError("forbidden", "You cannot cancel for that squad");
      }
      if (input.actingSquadId === undefined && controlledSideIds.length > 1) {
        throw new ApiClientError("validation_failed", "Choose which squad is withdrawing");
      }
      /**
       * These two mirror `assertCancellationAllowed` in `apps/web/src/server/qstash/service.ts`
       * and are not optional decoration.
       *
       * Without them the mock and the server disagree on the two states where a host is
       * most likely to reach for cancel: a `draft`, which the server says to discard
       * rather than cancel, and a `live` match, which it refuses outright. A screen built
       * against a mock that allows both would offer a working-looking button and take a
       * `rsvp_closed` it never planned a state for. That is the CB-22 shape — the board's
       * catalogued instance is `decideRsvp` allowing an RSVP while `live` where the mock
       * refused it, the same disagreement pointing the other way.
       */
      if (match.status === "draft" && !isOrganizer) {
        throw new ApiClientError("rsvp_closed", "Discard unpublished drafts instead of cancelling them");
      }
      if (match.status === "live" || match.status === "completed" || match.status === "settled" ||
          (match.status !== "draft" && state.now >= new Date(match.kickoffAt))) {
        throw new ApiClientError("rsvp_closed", "This match can no longer be cancelled");
      }
      match.status = "cancelled";
      return updated(match);
    },

    async undoFullTime(matchId) {
      const match = findMatch(matchId);
      assertMatchSquadsAvailable(match);
      if (!controlsMatch(match)) throw new ApiClientError("forbidden", "Only a match controller can undo Full time");
      if (!match.endedAt && match.status !== "cancelled" && fullTimeRestored.has(matchId)) return updated(match);
      if (match.status === "cancelled" || state.ratingsRevealedAt[matchId] || match.endedBy?.automatic !== false ||
          !match.endedAt || !match.fullTimeUndoUntil || state.now < new Date(match.endedAt) || state.now >= new Date(match.fullTimeUndoUntil)) {
        throw new ApiClientError("rsvp_closed", "Full time can only be undone within five minutes, before the safety close");
      }
      match.endedAt = null; match.endedBy = null; match.fullTimeUndoUntil = null; match.status = "live";
      match.ratingsRevealAt = new Date(mockMatchEndsAt(match).getTime() + RATING_WINDOW_MS).toISOString();
      fullTimeRestored.add(matchId);
      return updated(match);
    },

    async removeFromHistory(matchId) {
      const match = findMatch(matchId);
      assertMatchSquadsAvailable(match);
      if (!controlsMatch(match)) throw new ApiClientError('forbidden', 'Only a match controller can remove it from history');
      if (match.hiddenFromHistoryAt) return detailForCurrentViewer(match);
      const availableAt = historyRemovalAvailableAt(match.notPlayedAt ?? state.now, match.notPlayedAt);
      if (!canRemoveFromHistory({ cancelled: match.status === 'cancelled', controller: true, availableAt, now: state.now })) {
        throw new ApiClientError('rsvp_closed', 'Only cancelled matches whose undo window has closed can be removed from history');
      }
      match.hiddenFromHistoryAt = state.now.toISOString();
      historyRemovals.push({ matchId, userId: state.currentUserId, at: match.hiddenFromHistoryAt });
      return updated(match);
    },

    async setMatchNotPlayed(matchId, undo = false) {
      const match = findMatch(matchId);
      assertMatchSquadsAvailable(match);
      if (!controlsMatch(match)) throw new ApiClientError("forbidden", "Only a match controller can change whether this match happened");
      const prior = notPlayedSnapshots.get(matchId);
      if (undo) {
        if (match.hiddenFromHistoryAt) throw new ApiClientError('rsvp_closed', 'This match has been removed from history');
        if (!prior && notPlayedRestored.has(matchId) && match.status !== "cancelled") return detailForCurrentViewer(match);
        if (!prior || state.now.getTime() >= Date.parse(prior.markedAt) + NOT_PLAYED_UNDO_MS) {
          throw new ApiClientError("rsvp_closed", "The 72-hour undo window is not open");
        }
        Object.assign(match, copy(prior.match));
        match.notPlayedAt = null;
        for (const saved of prior.histories) {
          const player = state.players.find(candidate => candidate.id === saved.userId);
          if (player && saved.outcomes.length) {
            player.history.push(...saved.outcomes);
            player.history.sort((a, b) => b.kickoffAt.getTime() - a.kickoffAt.getTime());
            refreshNotPlayedProfile(player, saved.outcomes.length);
          }
        }
        if (prior.revealedAt) state.ratingsRevealedAt[matchId] = prior.revealedAt;
        notPlayedSnapshots.delete(matchId);
        notPlayedRestored.add(matchId);
      } else {
        if (prior) return detailForCurrentViewer(match);
        if (match.status === "cancelled" || match.status === "draft" || state.now < new Date(match.kickoffAt)) {
          throw new ApiClientError("rsvp_closed", "Only a published match after kickoff can be marked not played");
        }
        const markedAt = state.now.toISOString();
        const participantIds = new Set(match.players.map(player => player.userId));
        const histories = state.players.filter(player => participantIds.has(player.id)).map(player => ({ userId: player.id,
          outcomes: player.history.filter(outcome => outcome.kickoffAt.getTime() === Date.parse(match.kickoffAt)) }));
        notPlayedSnapshots.set(matchId, { match: copy(match), revealedAt: state.ratingsRevealedAt[matchId], markedAt, histories });
        for (const player of state.players) {
          const removed = histories.find(saved => saved.userId === player.id)?.outcomes.length ?? 0;
          if (removed) {
            player.history = player.history.filter(outcome => outcome.kickoffAt.getTime() !== Date.parse(match.kickoffAt));
            refreshNotPlayedProfile(player, -removed);
          }
        }
        notPlayedRestored.delete(matchId);
        match.notPlayedAt = markedAt;
        match.status = "cancelled";
        match.result = null;
        match.ratingsRevealedAt = null;
        delete state.ratingsRevealedAt[matchId];
        for (const player of match.players) { player.attendance = "unknown"; player.checkedInAt = null; }
      }
      refreshNotPlayedRatings(matchId);
      return updated(match);
    },

    async endMatch(matchId) {
      const match = findMatch(matchId);
      assertMatchSquadsAvailable(match);
      if (!controlsMatch(match)) {
        throw new ApiClientError("forbidden", "Only the caller or a squad owner or manager can end this match");
      }
      if (match.status === "cancelled") throw new ApiClientError("rsvp_closed", "This match was cancelled");
      if (match.endedAt) return detailForCurrentViewer(match);
      if (state.now < new Date(match.kickoffAt)) {
        throw new ApiClientError("rsvp_closed", "A match cannot end before kickoff");
      }
      if (["draft", "completed", "settled"].includes(match.status) ||
          state.now >= new Date(Date.parse(match.kickoffAt) + match.durationMin * 60_000)) {
        throw new ApiClientError("rsvp_closed", "This match has already ended");
      }
      match.endedAt = state.now.toISOString();
      match.ratingsRevealAt = new Date(state.now.getTime() + RATING_WINDOW_MS).toISOString();
      const actor = state.players.find(player => player.id === state.currentUserId);
      match.endedBy = { userId: state.currentUserId, displayName: actor ? footballDisplayName(actor) : "Match controller", automatic: false };
      match.fullTimeUndoUntil = new Date(Math.min(state.now.getTime() + FULL_TIME_UNDO_MS,
        Date.parse(match.kickoffAt) + match.durationMin * 60_000)).toISOString();
      fullTimeRestored.delete(matchId);
      match.status = "completed";
      return updated(match);
    },

    async approveGuest(matchId, playerId) {
      const match = findMatch(matchId);
      if (!match.awaySquad && !controlsPlayerSide(match, null)) {
        throw new ApiClientError(
          "forbidden",
          "Only the caller or a squad organiser can approve guests",
        );
      }
      if (match.status === "cancelled") {
        throw new ApiClientError("match_cancelled", "This match was cancelled");
      }
      if (match.status === "completed" || match.status === "settled") {
        throw new ApiClientError("rsvp_closed", "Guest approval is closed");
      }
      // Scoped to `web_guest` like the server's query is: a member is not a pending guest,
      // and approving one through this path would be a different thing wearing its name.
      const guest = match.players.find(
        (player) => player.id === playerId && player.source === "web_guest",
      );
      if (!guest) {
        throw new ApiClientError("not_found", "Pending guest not found");
      }
      const persistedSquadId = match.awaySquad
        ? guest.squadId ?? match.squad.id
        : null;
      if (match.awaySquad && !controlsPlayerSide(match, persistedSquadId)) {
        throw new ApiClientError("not_found", "Pending guest not found");
      }
      const rosterSquadId = resolveRosterSide(
        match,
        persistedSquadId ?? undefined,
        persistedSquadId ? [persistedSquadId] : [],
      );
      if (guest.isVerified) return detailForCurrentViewer(match);
      guest.isVerified = true;
      guest.squadId = rosterSquadId;
      if (arrivalCommitment(guest, match.kickoffAt) === "walk_in" && !guest.checkedInAt) { guest.checkedInAt = guest.firstCommittedAt!; guest.attendance = "present"; }
      return updated(absorbLegacyWaitlist(match));
    },

    async rejectGuest(matchId, playerId) {
      const match = findMatch(matchId);
      if (!match.awaySquad && !controlsPlayerSide(match, null)) {
        throw new ApiClientError(
          "forbidden",
          "Only the caller or a squad organiser can reject guests",
        );
      }
      if (match.status === "cancelled") {
        throw new ApiClientError("match_cancelled", "This match was cancelled");
      }
      if (match.status === "completed" || match.status === "settled") {
        throw new ApiClientError("rsvp_closed", "Guest rejection is closed");
      }
      const guest = match.players.find(
        (player) => player.id === playerId && player.source === "web_guest",
      );
      if (!guest) throw new ApiClientError("not_found", "Pending guest not found");
      const persistedSquadId = match.awaySquad
        ? guest.squadId ?? match.squad.id
        : null;
      if (match.awaySquad && !controlsPlayerSide(match, persistedSquadId)) {
        throw new ApiClientError("not_found", "Pending guest not found");
      }
      resolveRosterSide(
        match,
        persistedSquadId ?? undefined,
        persistedSquadId ? [persistedSquadId] : [],
      );
      if (guest.isVerified) {
        throw new ApiClientError("forbidden", "Only pending guests can be rejected");
      }
      match.players = match.players.filter((player) => player.id !== playerId);
      return updated(match);
    },

    async claimRole(matchId, input) {
      const match = findMatch(matchId);
      const matchRole = match.roles.find((candidate) => candidate.kind === input.kind);
      if (!matchRole) {
        throw new ApiClientError("not_found", "Role not found");
      }
      if (matchRole.claimedBy) {
        throw new ApiClientError("role_already_claimed", "Role is already claimed");
      }
      const player = state.players.find((candidate) => candidate.id === state.currentUserId);
      if (!player) {
        throw new ApiClientError("unauthorized", "No signed-in player");
      }
      matchRole.claimedBy = { id: player.id, displayName: footballDisplayName(player) };
      return updated(match);
    },

    async releaseRole(matchId, input) {
      const match = findMatch(matchId);
      const matchRole = match.roles.find((candidate) => candidate.kind === input.kind);
      if (!matchRole) {
        throw new ApiClientError("not_found", "Role not found");
      }
      if (matchRole.claimedBy?.id !== state.currentUserId) {
        throw new ApiClientError("forbidden", "Only the claimant can release this role");
      }
      matchRole.claimedBy = null;
      return updated(match);
    },

    /**
     * #273. Mirrors `sayOnMyWay` on the server, refusal for refusal, because the mock is what
     * the review fixtures and the demo run against — a laxer mock would let a screen be built
     * against states the real endpoint rejects.
     *
     * Deliberately **not** a check-in: no geofence, no window, no attendance. Only arriving
     * decides whether the match counted, and this is a courtesy to the people waiting.
     */
    async sayOnMyWay(matchId, input) {
      const match = findMatch(matchId);
      const rosterPlayer = currentRosterPlayer(match);
      if (!rosterPlayer || !countsAsConfirmed(rosterPlayer)) {
        throw new ApiClientError("forbidden", "Only a confirmed player can say they are on the way");
      }
      if (playerHasArrived(rosterPlayer)) {
        throw new ApiClientError("already_checked_in", "You are already down as here");
      }
      if (!acceptsMatchActions(match.status)) {
        throw new ApiClientError("rsvp_closed", "This match is no longer taking changes");
      }
      // Saying it again replaces: someone who said five minutes and is still walking can say
      // twenty. Nothing clears the pair, so a lapsed promise stays visible as what it was.
      rosterPlayer.onMyWayAt = state.now.toISOString();
      rosterPlayer.onMyWayEtaMin = input.etaMinutes;
      return updated(match);
    },

    async checkIn(matchId, input) {
      const match = findMatch(matchId);
      const rosterPlayer = currentRosterPlayer(match);
      if (!rosterPlayer || !rosterPlayer.isVerified || !rsvpCountsAsConfirmed(rosterPlayer.rsvp)) {
        throw new ApiClientError("forbidden", "RSVP before checking in");
      }
      if (rosterPlayer.checkedInAt) {
        throw new ApiClientError("already_checked_in", "Already checked in");
      }
      const kickoff = new Date(match.kickoffAt);
      const opensAt = new Date(kickoff.getTime() - 30 * 60_000);
      const closesAt = lineupClosesAt(
        kickoff,
        match.durationMin,
        match.endedAt ? new Date(match.endedAt) : null,
      );
      if (state.now < opensAt || state.now >= closesAt) {
        throw new ApiClientError("outside_checkin_window", "Check-in is not open");
      }
      const verificationSkipped = state.checkInGeofenceBypass === true;
      if (!verificationSkipped) {
        if (input.accuracyM === null || input.accuracyM > match.venue.checkinRadiusM) {
          throw new ApiClientError(
            "checkin_location_inaccurate",
            "Location is not precise enough to verify check-in",
          );
        }
        if (
          distanceMetres(input.lat, input.lng, match.venue.lat, match.venue.lng) >
          match.venue.checkinRadiusM
        ) {
          throw new ApiClientError("outside_checkin_radius", "Too far from the venue");
        }
      }
      rosterPlayer.checkedInAt = state.now.toISOString();
      rosterPlayer.attendance = arrivalAttendance(rosterPlayer, kickoff, state.now);
      (state.selfCheckIns ??= []).push({ userId: state.currentUserId, at: state.now.toISOString() });
      const profile = state.players.find(player => player.id === state.currentUserId);
      if (profile?.isFoundingMember && !profile.ogBadgeRevealedAt) profile.ogBadgeRevealedAt = state.now.toISOString();
      return { ...updated(match), checkInVerificationSkipped: verificationSkipped };
    },

    /**
     * The host adds somebody who is not on the app, and they count straight away.
     *
     * **`isVerified: true` at insert is the whole difference from a `web_guest`**, and it is
     * sub-decision 1 on the board: a host adding a player *is* the vouching, so there is
     * nobody left to approve them. A `host_added` row inserted unverified would reproduce
     * exactly the problem this route exists to solve — a person certainly coming who does
     * not count toward the threshold.
     *
     * **`source: "host_added"` matters beyond bookkeeping.** `adjudicateNoShows` will exclude
     * this source specifically, because such a row has no `userId` and — unlike a
     * `web_guest`, which `claimShadowProfiles` can attach to an account via its snap handle —
     * `addPlayerInput` carries no account identity, so it has no key to ever be claimed by.
     * Marking one a no-show writes to nobody, and there is no way to contest it. Scoping that
     * exclusion by "has no account" instead of by source would silently break the
     * guest-to-account bridge.
     *
     * **Capacity limits the pitch, not attendance.** The host records the person as confirmed;
     * automatic generation places later confirmations on that persisted squad's bench.
     */
    async addPlayer(matchId, input) {
      const parsed = addPlayerInput.safeParse(input);
      if (!parsed.success) {
        throw new ApiClientError("validation_failed", "Enter a guest name or jersey number");
      }
      input = parsed.data;
      const match = findMatch(matchId);
      const rosterSquadId = resolveRosterSide(
        match,
        input.squadId,
        match.awaySquad ? controlledSideIds(match) : [],
      );
      if (!controlsPlayerSide(match, rosterSquadId)) {
        throw new ApiClientError("forbidden", "Only a match controller can add a player");
      }
      if (match.status === "cancelled") {
        throw new ApiClientError("match_cancelled", "This match was cancelled");
      }
      const arrival = state.now >= new Date(match.kickoffAt);
      if (arrival && input.userId === state.currentUserId) throw new ApiClientError("forbidden", "Use check-in to record your own arrival");
      const closesAt = mockRatingRevealAt(match);
      if ((!acceptsMatchActions(match.status) && match.status !== "completed") || (arrival && (state.now >= closesAt || state.ratingsRevealedAt[match.id] != null))) {
        throw new ApiClientError("rsvp_closed", "This match is no longer taking changes");
      }
      refuseObjectionableName(input.name, "Guest name");
      const member = input.userId ? state.players.find(player => player.id === input.userId &&
        memberSideIds(match, player.id).includes(rosterSquadId ?? match.squad.id) && player.suspendedAt == null) : undefined;
      if (input.userId && !member) throw new ApiClientError("forbidden", "Choose an active squad member");
      const addedAfterFullTimeAt = state.now >= mockMatchEndsAt(match) ? state.now.toISOString() : null;
      const existing = input.userId ? match.players.find(player => player.userId === input.userId) : undefined;
      if (existing) {
        if (existing.squadId !== rosterSquadId) throw new ApiClientError("validation_failed", "An existing roster side cannot be changed");
        existing.firstCommittedAt ??= existing.commitment !== undefined || state.now < new Date(match.kickoffAt) ? state.now.toISOString() : null;
        existing.addedAfterFullTimeAt ??= addedAfterFullTimeAt;
        existing.rsvp = "in";
        existing.isVerified = true;
        if (arrival && !existing.checkedInAt) {
          existing.checkedInAt = state.now.toISOString();
          existing.attendance = arrivalAttendance(existing, new Date(match.kickoffAt), state.now);
        }
        return updated(match);
      }

      match.players.push({
        id: createId(),
        userId: input.userId ?? null,
        displayName: member?.displayName ?? input.name ?? `#${input.jerseyNo}`,
        avatarUrl: null,
        rsvp: "in",
        rsvpAt: state.now.toISOString(),
        firstCommittedAt: state.now.toISOString(), commitment: state.now < new Date(match.kickoffAt) ? "before_kickoff" : "walk_in", addedAfterFullTimeAt,
        source: input.userId ? "app" : "host_added",
        isVerified: true,
        squadId: rosterSquadId,
        checkedInAt: arrival ? state.now.toISOString() : null,
        attendance: arrival ? "present" : "unknown",
        team: null,
        lineupSlot: null,
        badge: "new",
        jerseyNo: input.jerseyNo ?? null,
        preferredPositions: input.preferredPosition ? [input.preferredPosition] : [],
      });
      return updated(absorbLegacyWaitlist(match));
    },

    /**
     * Removing a player the host added.
     *
     * **Scoped to `host_added` and refusing everything else.** The brief flagged this and it
     * is the whole safety of the route: a handler that deletes any roster row is a much
     * larger authority than the one approved, and would let a host silently remove a member
     * who had answered — no event they can see, no way to know. `approveGuest` is the
     * precedent for scoping a host action to a single source.
     *
     * **A hard removal rather than a soft one, and the reason is the frozen schema.** There
     * is no `removedAt` column and adding one is a migration, which needs the owner brief by
     * brief; the alternative soft form — setting `rsvp` to `out` — leaves the phantom on the
     * roster, which is the thing being removed. So the row goes, and a `player.host_removed`
     * event carries the history, which is this board's rule anyway: reliability is derived
     * from the log rather than stored.
     *
     * The lock snapshot holds `matchPlayers.id` and may already reference a removed row.
     * That is harmless as written — `selectNoShowCandidates` iterates the *fetched* players
     * and checks membership in the snapshot, so an id with no row simply never appears as a
     * candidate — but it is stated here rather than left to be rediscovered, because the
     * server half must keep that property.
     */
    async removePlayer(matchId, playerId) {
      const match = findMatch(matchId);
      const target = match.players.find((player) => player.id === playerId);
      const mayRemove = match.awaySquad == null
        ? match.hostId === state.currentUserId
        : controlsRoster(match) && controlledSideIds(match).includes(target?.squadId ?? "");
      if (!mayRemove) {
        throw new ApiClientError("forbidden", "Only the host can remove a player");
      }
      if (match.status === "cancelled") {
        throw new ApiClientError("match_cancelled", "This match was cancelled");
      }
      if (!acceptsMatchActions(match.status)) {
        throw new ApiClientError("rsvp_closed", "This match is no longer taking changes");
      }

      if (!target) throw new ApiClientError("not_found", "Player not found");
      if (target.source !== "host_added") {
        throw new ApiClientError("forbidden", "Only a player the host added can be removed");
      }

      match.players = match.players.filter((player) => player.id !== playerId);
      return updated(absorbLegacyWaitlist(match));
    },

    /**
     * Vouching, mirroring `decideVouch` on the server.
     *
     * The refusal order matters and follows the server exactly: the window is checked before
     * standing, so a player who is not entitled to vouch cannot learn from the difference
     * between two errors whether attendance review is open on a match they are not in.
     *
     * An already-resolved attendance is **not** an error. `decideVouch` returns
     * `already_resolved` and writes nothing, so a second tap on a player somebody else just
     * vouched for is a no-op rather than a failure — the honest answer, since the thing the
     * caller wanted is already true.
     */
    async vouchForPlayer(matchId, playerId, input = {}) {
      const match = findMatch(matchId);
      const status = recompute(match, state.players, state.squads, state.currentUserId,
        state.now, state.ratings, state.ratingsRevealedAt).status;
      if (status === "settled") {
        throw new ApiClientError("rsvp_closed", "Attendance review has closed");
      }
      if (status !== "completed" && status !== "live") {
        throw new ApiClientError("rsvp_closed", "Attendance review is not open");
      }

      const subject = match.players.find((player) => player.id === playerId);
      if (!subject) throw new ApiClientError("not_found", "Player not found");

      const viewer = match.players.find((player) => player.userId === state.currentUserId);
      const isSelf = subject.userId === state.currentUserId;
      const isTeammate = controlsPlayerSide(match, subject.squadId ?? null) || (subject.squadId ?? match.squad.id) === (viewer?.squadId ?? match.squad.id);
      const viewerAttended = viewer?.checkedInAt != null;
      const isHost = controlsPlayerSide(match, subject.squadId ?? null);
      if (isSelf || !isTeammate || (!isHost && !viewerAttended)) {
        throw new ApiClientError("forbidden", "Only someone who took part may vouch for a teammate");
      }
      if (!isHost && !match.players.some((player) => player.checkedInAt !== null)) {
        throw new ApiClientError("forbidden", "Attendance repair requires a location-verified check-in");
      }

      // Already resolved: nothing to correct, and no error either.
      const repairable = subject.attendance === "no_show" || (subject.attendance === "unknown" &&
        (subject.rsvp === "in" || subject.rsvp === "conditional") && subject.isVerified);
      if (!repairable) return copy(updated(match));

      const parsed = vouchAttendanceInput.safeParse(input);
      if (!parsed.success) throw new ApiClientError('validation_failed', 'Choose a valid arrival time');
      const arrivedAt = parsed.data.arrivedAt !== undefined ? new Date(parsed.data.arrivedAt) : defaultVouchArrival(subject, match.kickoffAt, state.now);
      if (!validVouchArrival(match, arrivedAt, state.now)) throw new ApiClientError('validation_failed', 'Choose a valid arrival time');
      subject.attendance = arrivalAttendance(subject, new Date(match.kickoffAt), arrivedAt);
      const prior = subject.userId ? latenessAudits.get(matchId)?.[subject.userId] : undefined;
      if (prior && subject.userId) {
        const corrected = settledArrivalRating({ ...prior, ...subject, rulesVersion: prior.rulesVersion,
          kickoffAt: new Date(match.kickoffAt), checkedInAt: arrivedAt,
          firstCommittedAt: subject.firstCommittedAt ? new Date(subject.firstCommittedAt) : null,
          arrangedArrivalAt: subject.arrangedArrivalAt ? new Date(subject.arrangedArrivalAt) : null,
          addedAfterFullTimeAt: subject.addedAfterFullTimeAt ? new Date(subject.addedAfterFullTimeAt) : null });
        latenessAudits.get(matchId)![subject.userId] = corrected;
        if (corrected.penalty > prior.penalty) (state.recruitingDeductions ??= []).push({ userId: subject.userId, matchId, id: createId() });
        refreshNotPlayedRatings(matchId);
      }
      subject.checkedInAt = arrivedAt.toISOString();
      subject.attendanceVouchedBy = {
        userId: state.currentUserId,
        at: state.now.toISOString(),
        displayName: viewer?.displayName ?? "The host",
      };
      subject.canVouchAttendance = false;
      subject.canUndoAttendanceVouch = true;
      return copy(updated(match));
    },

    async correctVouchedArrival(matchId, playerId, input) {
      const match = findMatch(matchId);
      const status = recompute(match, state.players, state.squads, state.currentUserId, state.now, state.ratings, state.ratingsRevealedAt).status;
      if (status !== 'live' && status !== 'completed') throw new ApiClientError('rsvp_closed', 'Attendance review has closed');
      const subject = match.players.find(player => player.id === playerId);
      if (!subject) throw new ApiClientError('not_found', 'Player not found');
      if (!controlsPlayerSide(match, subject.squadId ?? null) || !subject.attendanceVouchedBy
        || (subject.attendance !== 'present' && subject.attendance !== 'late')) throw new ApiClientError('forbidden', 'Only a controller can correct a vouched arrival');
      const parsed = correctVouchedArrivalInput.safeParse(input);
      if (!parsed.success) throw new ApiClientError('validation_failed', 'Choose a valid arrival time');
      const arrivedAt = new Date(parsed.data.arrivedAt);
      if (!validVouchArrival(match, arrivedAt, state.now)) throw new ApiClientError('validation_failed', 'Choose a valid arrival time');
      subject.checkedInAt = arrivedAt.toISOString();
      subject.attendance = arrivalAttendance(subject, new Date(match.kickoffAt), arrivedAt);
      return copy(updated(match));
    },

    async undoVouchForPlayer(matchId, playerId) {
      const match = findMatch(matchId);
      const status = recompute(match, state.players, state.squads, state.currentUserId,
        state.now, state.ratings, state.ratingsRevealedAt).status;
      if (status !== "completed") {
        throw new ApiClientError("rsvp_closed", "Attendance review is not open");
      }
      const subject = match.players.find((player) => player.id === playerId);
      if (!subject) throw new ApiClientError("not_found", "Player not found");
      const originalReporterId = subject.attendanceVouchedBy?.userId;
      if (match.hostId !== state.currentUserId && originalReporterId !== state.currentUserId) {
        throw new ApiClientError("forbidden", "Only the host or the person who vouched may undo it");
      }
      if ((subject.attendance !== "present" && subject.attendance !== "late") || !originalReporterId) return copy(updated(match));
      subject.attendance = "no_show";
      subject.checkedInAt = null;
      subject.attendanceVouchedBy = null;
      subject.canUndoAttendanceVouch = false;
      subject.canVouchAttendance = true;
      return copy(updated(match));
    },

    /**
     * One checked-in player rates another checked-in player after the match.
     *
     * The mock stores the internal engine score so its behaviour cannot agree with the UI
     * while disagreeing with the eventual database write. Repeating the same pair replaces
     * the still-hidden value: a corrected tap before reveal is one rating, matching the
     * database's unique `(match, rater, ratee)` resource rather than creating a duplicate.
     */
    async ratePlayer(matchId, playerId, input) {
      const match = findMatch(matchId);
      const status = recompute(match, state.players, state.squads, state.currentUserId,
        state.now, state.ratings, state.ratingsRevealedAt).status;
      if (status !== "completed" || state.ratingsRevealedAt[match.id] !== undefined ||
          !ratingWindowIsOpen(match, state.now, state.ratingsRevealedAt)) {
        throw new ApiClientError("rsvp_closed", "The rating window is not open");
      }
      const rater = mockRatingMember(match, state.squads, state.players, state.currentUserId);
      if (!rater) {
        throw new ApiClientError("forbidden", "Only an active squad member may rate");
      }
      const ratee = match.players.find((player) => player.id === playerId);
      if (!ratee) throw new ApiClientError("not_found", "Player not found");
      const blocked = ratee.userId !== null && (
        blockedUsers.some((block) => block.blockedUserId === ratee.userId) ||
        blockedByUsers.has(ratee.userId)
      );
      const accountBacked = hasActiveProfileAccount(state.currentUserId) &&
        hasActiveProfileAccount(ratee.userId);
      const rateeProfile = state.players.find((player) => player.id === ratee.userId);
      const allowed = canRate(
        accountBacked ? rater : { ...rater, userId: null },
        accountBacked ? ratee : { ...ratee, userId: null },
        {
          windowOpen: status === "completed",
          blocked,
          homeSquadId: match.squad.id,
          awaySquadId: match.awaySquad?.id ?? null,
          rateeAllowsCrossSquadRatings: rateeProfile?.allowCrossSquadRatings ?? false,
        },
      );
      if (!allowed) {
        if (ratee.userId === null || !attended(ratee)) {
          throw new ApiClientError("forbidden", "Only a checked-in member may be rated");
        }
        if (ratee.userId === state.currentUserId) {
          throw new ApiClientError("forbidden", "You cannot rate yourself");
        }
        throw new ApiClientError("forbidden", "This interaction is not available");
      }
      const rateeId = ratee.userId;
      if (!rateeId) throw new Error("Rating eligibility admitted an accountless player");

      const stored: MockRating = {
        submittedAt: state.now.toISOString(),
        matchId,
        raterId: state.currentUserId,
        rateeId,
        stars: input.stars,
        overall: ratingStarsToEngineScore(input.stars),
      };
      const existingIndex = state.ratings.findIndex(
        (rating) =>
          rating.matchId === matchId &&
          rating.raterId === state.currentUserId &&
          rating.rateeId === rateeId,
      );
      if (existingIndex === -1) state.ratings.push(stored);
      else {
        const previous = state.ratings[existingIndex];
        stored.firstSubmittedAt = previous?.firstSubmittedAt ?? previous?.submittedAt;
        state.ratings[existingIndex] = stored;
      }
      revealMockRatings(matchId, true);

      return copy({ matchId, playerId, stars: input.stars });
    },

    async voteForMvp(matchId, candidatePlayerId) {
      const match = findMatch(matchId);
      const voter = currentRosterPlayer(match);
      const candidate = match.players.find((player) => player.id === candidatePlayerId);
      if (!candidate) throw new ApiClientError("not_found", "Player not found");
      const windowOpen = match.status === "completed" &&
        ratingWindowIsOpen(match, state.now, state.ratingsRevealedAt);
      const blocked = candidate.userId !== null && (
        blockedUsers.some((block) => block.blockedUserId === candidate.userId) ||
        blockedByUsers.has(candidate.userId)
      );
      if (!canVoteForMvp(voter, candidate, {
        windowOpen,
        blocked,
        homeSquadId: match.squad.id,
        awaySquadId: match.opponentResponse?.status === "accepted" ? match.awaySquad?.id ?? null : null,
      })) {
        if (voter?.id === candidate.id || candidate.userId === state.currentUserId) {
          throw new ApiClientError("forbidden", "You cannot vote for yourself");
        }
        throw new ApiClientError("forbidden", "This interaction is not available");
      }
      state.mvpVotes ??= {};
      state.mvpVotes[`${matchId}:${state.currentUserId}`] = candidate.id;
      return copy({ matchId, candidatePlayerId: candidate.id });
    },

    async clearMvpVote(matchId) {
      const match = findMatch(matchId);
      const voter = currentRosterPlayer(match);
      const windowOpen = match.status === "completed" &&
        ratingWindowIsOpen(match, state.now, state.ratingsRevealedAt) &&
        voter !== undefined && attended(voter);
      if (!windowOpen) throw new ApiClientError("rsvp_closed", "The MVP voting window is not open");
      if (state.mvpVotes) delete state.mvpVotes[`${matchId}:${state.currentUserId}`];
      return { cleared: true };
    },

    async tapInAsGuest(slug, input) {
      const parsed = guestTapInInput.safeParse(input);
      if (!parsed.success) {
        throw new ApiClientError("validation_failed", "Guest details are invalid");
      }
      const guest = parsed.data;
      const match = findBySlug(slug);
      const rosterSquadId = resolveRosterSide(
        match,
        guest.squadId,
        match.awaySquad
          ? match.opponentResponse?.status === "accepted"
            ? [match.squad.id, match.awaySquad.id]
            : match.opponentResponse?.status === "pending"
              ? [match.squad.id]
              : []
          : [],
      );
      match.players.push({
        id: createId(),
        userId: null,
        displayName: guest.name,
        avatarUrl: null,
        rsvp: "in",
        rsvpAt: state.now.toISOString(),
        firstCommittedAt: state.now.toISOString(), commitment: state.now < new Date(match.kickoffAt) ? "before_kickoff" : "walk_in",
        source: "web_guest",
        isVerified: false,
        squadId: rosterSquadId,
        checkedInAt: null,
        attendance: "unknown",
        team: null,
        lineupSlot: null,
        badge: "new",
        jerseyNo: guest.jerseyNo ?? null,
        preferredPositions: guest.preferredPosition ? [guest.preferredPosition] : [],
      });
      updated(match);
      return copy(publicMatch(findBySlug(slug), state, null));
    },

    async me() {
      const profile = state.players.find(player => player.id === state.currentUserId);
      if (profile?.isFoundingMember && !profile.ogBadgeRevealedAt && state.selfCheckIns?.some(event =>
        event.userId === state.currentUserId && Date.parse(event.at) <= state.now.getTime())) {
        profile.ogBadgeRevealedAt = state.now.toISOString();
      }
      return privateProfileForCurrentViewer();
    },

    async updateProfile(input) {
      const player = state.players.find((candidate) => candidate.id === state.currentUserId);
      if (!player) {
        throw new ApiClientError("unauthorized", "No signed-in player");
      }
      if (input.recruitingSeen !== undefined) {
        if (Object.entries(input).some(([key, value]) => key !== 'recruitingSeen' && value !== undefined) ||
          !state.recruitingDeductions?.some(row => row.userId === player.id && row.id === input.recruitingSeen)) {
          throw new ApiClientError('validation_failed', 'That lateness deduction is not yours.');
        }
        const seen = (state.recruitingSeen ??= {})[player.id] ??= [];
        if (!seen.includes(input.recruitingSeen)) seen.push(input.recruitingSeen);
        return privateProfileForCurrentViewer();
      }
      const parsed = updateProfileInput.safeParse(input);
      if (!parsed.success) {
        throw new ApiClientError("validation_failed", "Profile changes are invalid");
      }
      const update = parsed.data;
      if (update.displayedBadge !== undefined) {
        if (Object.entries(update).some(([key, value]) => key !== 'displayedBadge' && value !== undefined)) {
          throw new ApiClientError('validation_failed', 'Save your badge separately from other profile changes.');
        }
        if (!recruitingFor(player).earnedBadges.includes(update.displayedBadge)) {
          throw new ApiClientError('validation_failed', 'Choose a badge you have earned.');
        }
        (state.displayedBadges ??= {})[player.id] = update.displayedBadge;
      }
      if (update.showDayRating !== undefined) player.showDayRating = update.showDayRating;
      refuseObjectionableName(update.displayName, "Account name");
      refuseObjectionableName(update.nickname, "Nickname");
      /**
       * `undefined` means leave it; `null` is a value and clears it. Guarding on
       * `!== undefined` treats an absent key and an explicitly-undefined one the same way,
       * which is what the schema means by optional — whereas `??` on the assignment would
       * collapse null into "leave it" and make clearing a jersey number impossible.
       */
      if (update.displayName !== undefined) player.displayName = update.displayName;
      if (update.nickname !== undefined) player.nickname = update.nickname;
      if (update.snapHandle !== undefined) player.snapHandle = update.snapHandle;
      if (update.socialPlatform !== undefined) player.socialPlatform = update.socialPlatform;
      if (update.positions !== undefined) player.positions = [...update.positions];
      if (update.jerseyNo !== undefined) player.jerseyNo = update.jerseyNo;
      if (update.matchNotificationsEnabled !== undefined) {
        player.matchNotificationsEnabled = update.matchNotificationsEnabled;
      }
      if (update.matchCallsNotificationsEnabled !== undefined) player.matchCallsNotificationsEnabled = update.matchCallsNotificationsEnabled;
      if (update.checkInNotificationsEnabled !== undefined) player.checkInNotificationsEnabled = update.checkInNotificationsEnabled;
      if (update.squadReachNotificationsEnabled !== undefined) player.squadReachNotificationsEnabled = update.squadReachNotificationsEnabled;
      if (update.resultsNotificationsEnabled !== undefined) player.resultsNotificationsEnabled = update.resultsNotificationsEnabled;
      if (update.squadAdminNotificationsEnabled !== undefined) player.squadAdminNotificationsEnabled = update.squadAdminNotificationsEnabled;
      if (update.allowCrossSquadRatings !== undefined) {
        player.allowCrossSquadRatings = update.allowCrossSquadRatings;
      }
      if (update.visibility !== undefined) player.visibility = update.visibility;
      if (update.onboardingVersion !== undefined) {
        player.onboardingVersion = update.onboardingVersion;
      }
      if (update.appMode !== undefined) {
        player.appMode = update.appMode;
        player.appModeChosenAt ??= state.now.toISOString();
      }
      return privateProfileForCurrentViewer();
    },

    async createModerationReport(input) {
      const parsed = createModerationReportInput.safeParse(input);
      if (!parsed.success) throw new ApiClientError("validation_failed", "Report details are invalid");
      if (parsed.data.targetType === "user" && parsed.data.targetId === state.currentUserId) {
        throw new ApiClientError("validation_failed", "You cannot report yourself");
      }
      const existing = moderationReports.find((report) =>
        report.reporterId === state.currentUserId &&
        report.targetType === parsed.data.targetType &&
        report.targetId === parsed.data.targetId &&
        report.category === parsed.data.category &&
        (report.status === "open" || report.status === "reviewing")
      );
      if (existing) return copy(existing);
      const now = state.now.toISOString();
      const report: ModerationReport = {
        id: createId(),
        reporterId: state.currentUserId,
        targetType: parsed.data.targetType,
        targetId: parsed.data.targetId,
        targetLabel: parsed.data.targetType === "user"
          ? state.players.find((player) => player.id === parsed.data.targetId)?.displayName ?? "Player"
          : parsed.data.targetType === "squad"
            ? state.squads.find((squad) => squad.id === parsed.data.targetId)?.name ?? "Squad"
            : parsed.data.targetType === "venue"
              ? (() => {
                const target = venueCatalogue.find(venue => venue.id === parsed.data.targetId);
                if (!target) throw new ApiClientError("not_found", "Venue not found");
                return target.name;
              })()
              : (() => {
              const target = state.matches.find((match) => match.id === parsed.data.targetId);
              if (!target) throw new ApiClientError("not_found", "Match not found");
              return matchTitle(target);
            })(),
        category: parsed.data.category,
        details: parsed.data.details?.trim() || null,
        status: "open",
        reviewedBy: null,
        reviewedAt: null,
        resolutionNote: null,
        createdAt: now,
        updatedAt: now,
      };
      moderationReports.push(report);
      return copy(report);
    },

    async submitFeedback(input) {
      const parsed = submitFeedbackInput.safeParse(input);
      if (!parsed.success) throw new ApiClientError("validation_failed", "Say what happened first");
      // The demo answers like the server and keeps nothing anybody could read back: fictional data
      // is the whole point, and a demo that collected real complaints would be a surprise.
      if (containsObjectionableText(parsed.data.text)) {
        throw new ApiClientError("validation_failed", "Feedback contains language that is not allowed");
      }
      return { id: createId(), createdAt: state.now.toISOString() };
    },

    async listUserBlocks() {
      return copy(blockedUsers.flatMap((block) => {
        const blockedPlayer = state.players.find((player) => player.id === block.blockedUserId);
        return blockedPlayer ? [{ ...block, displayName: blockedPlayer.displayName }] : [];
      }));
    },

    async blockUser(userId) {
      if (userId === state.currentUserId) {
        throw new ApiClientError("validation_failed", "You cannot block yourself");
      }
      const blockedPlayer = state.players.find((player) => player.id === userId);
      if (!blockedPlayer) {
        throw new ApiClientError("not_found", "Player not found");
      }
      const existing = blockedUsers.find((block) => block.blockedUserId === userId);
      if (existing) return copy({ ...existing, displayName: blockedPlayer.displayName });
      const block = {
        blockedUserId: userId,
        createdAt: state.now.toISOString(),
      };
      blockedUsers.push(block);
      return copy({ ...block, displayName: blockedPlayer.displayName });
    },

    async unblockUser(userId) {
      const index = blockedUsers.findIndex((block) => block.blockedUserId === userId);
      if (index >= 0) blockedUsers.splice(index, 1);
    },

    /**
     * CV-82. **Strips `history` exactly as `listPlayers` does** — it is internal to the mock's
     * reliability maths and is not on `PlayerSummary`, so returning it would let a screen read a
     * field the real API never sends.
     */
    async getPlayer(playerId: string) {
      const player = state.players.find((row) => row.id === playerId);
      const sharesActiveSquad = state.squads.some((squad) =>
        squad.archivedAt === null && squad.memberIds.includes(state.currentUserId) && squad.memberIds.includes(playerId));
      if (!player || (player.visibility === "private" && playerId !== state.currentUserId && !sharesActiveSquad)) {
        throw new ApiClientError("not_found", "Player not found");
      }
      const {
        history: _history,
        showDayRating: _showDayRating,
        matchNotificationsEnabled: _matchNotificationsEnabled,
        matchCallsNotificationsEnabled: _matchCallsNotificationsEnabled,
        checkInNotificationsEnabled: _checkInNotificationsEnabled,
        squadReachNotificationsEnabled: _squadReachNotificationsEnabled,
        resultsNotificationsEnabled: _resultsNotificationsEnabled,
        squadAdminNotificationsEnabled: _squadAdminNotificationsEnabled,
        allowCrossSquadRatings: _allowCrossSquadRatings,
        visibility: _visibility,
        onboardingVersion: _onboardingVersion,
        lineupViewMode: _lineupViewMode,
        lineupViewRevision: _lineupViewRevision,
        appMode: _appMode,
        appModeChosenAt: _appModeChosenAt,
        ...summary
      } = withMvpAwards(player);
      return copy(summary);
    },

    /**
     * **CV-165. Blocked people stay in the list.**
     *
     * The CV-156 rework excluded them here to match a confirmation alert that promised you would
     * no longer see each other. **The alert was the thing that was wrong.** Excluding made
     * unblocking unreachable — the profile is the only screen that reads `listUserBlocks` — and it
     * made a squad of eight report seven, which the owner reported as a lie because it is one.
     *
     * **The mock only ever models the viewer's own blocks**, so every filter it had was the
     * blocker's direction and all of it goes. The server keeps the opposite direction, where
     * someone who blocked *you* stays hidden; there is no fixture concept for that here, and
     * inventing one would be mock behaviour with no server counterpart.
     */
    async listPlayers(squadId?: string) {
      if (squadId) {
        const squad = state.squads.find((candidate) => candidate.id === squadId);
        const members = new Set(squad?.memberIds ?? []);
        return copy(state.players
          .filter((player) => members.has(player.id))
          .map(withMvpAwards)
          .map(({
            history: _history,
            showDayRating: _showDayRating,
            matchNotificationsEnabled: _preference,
            matchCallsNotificationsEnabled: _matchCallsPreference,
            checkInNotificationsEnabled: _checkInPreference,
            squadReachNotificationsEnabled: _squadReachPreference,
            resultsNotificationsEnabled: _resultsPreference,
            squadAdminNotificationsEnabled: _squadAdminPreference,
            allowCrossSquadRatings: _ratingPreference,
            visibility: _visibility,
            onboardingVersion: _onboardingVersion,
            lineupViewMode: _lineupViewMode,
            lineupViewRevision: _lineupViewRevision,
            appMode: _appMode,
            appModeChosenAt: _appModeChosenAt,
            ...player
          }) => player));
      }
      return copy(
        state.players.filter((player) => (player.visibility === "public" ||
          player.id === state.currentUserId || state.squads.some((squad) =>
            squad.archivedAt === null && squad.memberIds.includes(state.currentUserId) && squad.memberIds.includes(player.id))))
        .map(withMvpAwards)
        .map(({
          history: _history,
          showDayRating: _showDayRating,
          matchNotificationsEnabled: _preference,
          matchCallsNotificationsEnabled: _matchCallsPreference,
          checkInNotificationsEnabled: _checkInPreference,
          squadReachNotificationsEnabled: _squadReachPreference,
          resultsNotificationsEnabled: _resultsPreference,
          squadAdminNotificationsEnabled: _squadAdminPreference,
          allowCrossSquadRatings: _ratingPreference,
          visibility: _visibility,
          onboardingVersion: _onboardingVersion,
          lineupViewMode: _lineupViewMode,
          lineupViewRevision: _lineupViewRevision,
          appMode: _appMode,
          appModeChosenAt: _appModeChosenAt,
          ...player
        }) => player),
      );
    },

    async searchPlayers(query: string) {
      const normalized = query.trim().toLocaleLowerCase();
      if (normalized.length < 2) return [];
      const players = await this.listPlayers();
      return players.filter((player) => (
        player.displayName.toLocaleLowerCase().includes(normalized) ||
        player.nickname?.toLocaleLowerCase().includes(normalized) ||
        player.snapHandle?.toLocaleLowerCase().includes(normalized)
      )).slice(0, 20);
    },

    /**
     * Registration is an upsert keyed on the **token**, not on the user, and the mock
     * models that deliberately because it is the half that can leak.
     *
     * A device token outlives whoever is signed in on it. Sign out, hand the phone to a
     * teammate, let them sign in, and the same token now belongs to a different person — so
     * a row keyed on `userId` would leave the previous owner still attached and send their
     * reminders to somebody else's lock screen. The server's unique index is on `token` for
     * this reason, and the mock has to agree or the two disagree on the one case that
     * matters. See `registerPushToken` in `apps/web/src/server/push/service.ts`.
     */
    async registerPushToken(input: RegisterPushTokenInput) {
      if (!state.players.some((candidate) => candidate.id === state.currentUserId)) {
        throw new ApiClientError("unauthorized", "No signed-in player");
      }
      const lastSeenAt = new Date(state.now).toISOString();
      const existing = state.pushTokens.find((candidate) => candidate.token === input.token);
      if (existing) {
        existing.userId = state.currentUserId;
        existing.platform = input.platform;
        existing.lastSeenAt = lastSeenAt;
      } else {
        state.pushTokens.push({
          token: input.token,
          platform: input.platform,
          userId: state.currentUserId,
          lastSeenAt,
        });
      }
      return { token: input.token, platform: input.platform, lastSeenAt };
    },

    /* ---- Squads (CB-28) ---- */

    async listMySquads() {
      return state.squads
        .filter((squad) => squad.suspendedAt == null && squad.memberIds.includes(state.currentUserId))
        .map(memberSquad);
    },

    /**
     * Global search, matching name or handle.
     *
     * **Archived squads are excluded.** Search exists to find something to join, and joining
     * an archived squad is refused — so listing one offers a door that does not open, which
     * is the dead-control failure this codebase keeps rejecting.
     *
     * An empty query returns nothing rather than everything: "show me every squad in the
     * system" is not a question this screen asks, and answering it would turn a search box
     * into a directory of every group in the product.
     */
    async searchSquads(query) {
      const needle = query.trim().toLowerCase();
      if (needle === "") return [];
      return state.squads
        .filter((squad) =>
          squad.archivedAt === null &&
          squad.suspendedAt == null &&
          squad.visibility === "public" &&
          (squad.name.toLowerCase().includes(needle) || squad.handle.includes(needle)))
        .map((squad) => ({
          id: squad.id,
          name: squad.name,
          handle: squad.handle,
          crest: squad.crest ?? null,
          memberCount: squad.memberIds.length,
        }));
    },

    /**
     * The `n` most popular public squads — CV-135, offered at orientation so someone does not
     * create a duplicate "Mandem FC" not knowing the real one already exists.
     *
     * **"Popular" is member count, restricted to squads that have hosted at least one match
     * ever.** Same rule as the server's `popularSquads`, and it is not a detail: ranking on
     * `memberCount` alone rewards a squad that accumulated members and never organised a game
     * over a smaller squad that plays every week. Ties break on name, matching `searchSquads`'s
     * own determinism reasoning.
     */
    async popularSquads(limit = 3) {
      const squadsWithAMatch = new Set(state.matches.map((match) => match.squad.id));
      return state.squads
        .filter((squad) =>
          squad.archivedAt === null &&
          squad.visibility === "public" &&
          squadsWithAMatch.has(squad.id))
        .sort((a, b) => b.memberIds.length - a.memberIds.length || a.name.localeCompare(b.name))
        .slice(0, limit)
        .map((squad) => ({
          id: squad.id,
          name: squad.name,
          handle: squad.handle,
          crest: squad.crest ?? null,
          memberCount: squad.memberIds.length,
        }));
    },

    /**
     * Creates a squad and joins the creator to it in one step.
     *
     * **The handle is derived, never supplied.** `normalizeSquadHandle` is the same function
     * migration 0001 used to backfill, so the mock and the database cannot disagree about
     * what a name normalises to. Uniqueness is on the handle rather than the name, per the
     * brief: the display name may change later, but the thing people search for and join has
     * to stay unambiguous.
     *
     * A colliding handle is `validation_failed` rather than a silent suffix. Inventing
     * `calvin-ballers-2` would hand somebody a squad they did not ask to create and make the
     * two indistinguishable in search.
     */
    listReferrals() { return copy(state.referralData?.rows ?? []); },
    async referral() { return referralApi.referral(); },
    async applyReferral(input) { return referralApi.applyReferral(input); },
    async createSquad(input) {
      const parsed = createSquadInput.safeParse(input);
      if (!parsed.success) {
        throw new ApiClientError("validation_failed", "Squad name must be 2 to 40 characters");
      }
      const name = parsed.data.name;
      refuseObjectionableName(name, "Squad name");
      const handle = normalizeSquadHandle(name);
      if (handle === "") {
        throw new ApiClientError("validation_failed", "That name has no letters or numbers in it");
      }
      if (state.squads.some((squad) => squad.handle === handle)) {
        throw new ApiClientError("validation_failed", "A squad with that name already exists");
      }
      const squad = {
        id: createId(),
        name,
        handle,
        createdBy: state.currentUserId,
        memberIds: [state.currentUserId],
        memberRoles: { [state.currentUserId]: "owner" as const },
        archivedAt: null,
        visibility: "public" as const,
        visibilityChangedBy: null,
        visibilityChangedAt: null,
        crest: input.crest ?? null,
        // Mirrors the server: the offer is resolved rather than trusted, so the mock cannot
        // hold a zone the real one would have rejected.
        timezone: resolveSquadTimeZone(input.timezone),
      };
      state.squads.push(squad);
      referralApi.qualify();
      return memberSquad(squad);
    },

    async renameSquad(squadId, input) {
      const squad = state.squads.find((candidate) => candidate.id === squadId);
      if (!squad) throw new ApiClientError("squad_not_found", "Squad not found");
      if (squad.createdBy !== state.currentUserId) {
        throw new ApiClientError("forbidden", "Only the squad owner can rename it");
      }
      if (squad.archivedAt !== null) {
        throw new ApiClientError("squad_archived", "This squad has been archived");
      }
      const parsed = renameSquadInput.safeParse(input);
      if (!parsed.success) {
        throw new ApiClientError("validation_failed", "Squad name must be 2 to 40 characters");
      }
      const name = parsed.data.name;
      refuseObjectionableName(name, "Squad name");
      if (normalizeSquadHandle(name) === "") {
        throw new ApiClientError("validation_failed", "That name has no letters or numbers in it");
      }
      if (parsed.data.crest !== undefined) squad.crest = parsed.data.crest ?? null;
      squad.name = name;
      return memberSquad(squad);
    },

    async updateSquadVisibility(squadId, input) {
      const squad = state.squads.find((candidate) => candidate.id === squadId);
      if (!squad) throw new ApiClientError("squad_not_found", "Squad not found");
      if (squad.archivedAt !== null) {
        throw new ApiClientError("squad_archived", "This squad has been archived");
      }
      const actorRole = mockSquadRole(squad, state.currentUserId);
      if (!squad.memberIds.includes(state.currentUserId) ||
        (actorRole !== "owner" && actorRole !== "manager")) {
        throw new ApiClientError(
          "forbidden",
          "Only squad owners and managers can change visibility",
        );
      }
      const parsed = updateSquadVisibilityInput.safeParse(input);
      if (!parsed.success) {
        throw new ApiClientError("validation_failed", "Visibility must be public or private");
      }
      if (squad.visibility !== parsed.data.visibility) {
        squad.visibility = parsed.data.visibility;
        squad.visibilityChangedBy = state.currentUserId;
        squad.visibilityChangedAt = state.now.toISOString();
      }
      return memberSquad(squad);
    },

    async archiveSquad(squadId) {
      const squad = state.squads.find((candidate) => candidate.id === squadId);
      if (!squad) throw new ApiClientError("squad_not_found", "Squad not found");
      if (squad.createdBy !== state.currentUserId) {
        throw new ApiClientError("forbidden", "Only the squad owner can archive it");
      }
      squad.archivedAt ??= state.now.toISOString();
      cancelCompetitionsForSquad(squadId);
      return memberSquad(squad);
    },

    /**
     * **Mirrors `invitations.ts` on the two things a screen can observe** — an invitation does not
     * make you a member, and answering removes it from the list. The mock holds no invitations
     * until one is seeded, so a screen built against it sees the empty state by default, which is
     * the state most people will be in.
     */
    async inviteToSquad(squadId, inviteeId) {
      const squad = state.squads.find((row) => row.id === squadId);
      if (!squad) throw new ApiClientError("squad_not_found", "Squad not found");
      if (squad.archivedAt !== null) {
        throw new ApiClientError("squad_archived", "This squad has been archived");
      }
      if (!squad.memberIds.includes(state.currentUserId)) {
        throw new ApiClientError("not_a_squad_member", "You are not in this squad");
      }
      if (squad.memberIds.includes(inviteeId)) {
        throw new ApiClientError("validation_failed", "They are already in this squad");
      }
      const invitee = state.players.find((player) => player.id === inviteeId);
      const existing = state.squadInvitations.find(
        (row) => row.view.squad.id === squadId && row.inviteeId === inviteeId);
      if (existing) {
        // Re-inviting after a decline renews rather than duplicating, mirroring the server's
        // `onConflictDoUpdate` against the unique index.
        existing.status = "pending";
        return;
      }
      state.squadInvitations.push({
        id: `invitation-${state.squadInvitations.length + 1}`,
        inviteeId,
        status: "pending",
        view: {
          id: `invitation-${state.squadInvitations.length + 1}`,
          squad: {
            id: squad.id,
            name: squad.name,
            handle: squad.handle,
            crest: squad.crest ?? null,
            memberCount: squad.memberIds.length,
          },
          invitedByName: state.players.find((p) => p.id === state.currentUserId)?.displayName
            ?? "A squad member",
          createdAt: state.now.toISOString(),
        },
      });
      void invitee;
    },

    async listSquadPendingInvitations(squadId) {
      const squad = state.squads.find((row) => row.id === squadId);
      if (!squad) throw new ApiClientError("squad_not_found", "Squad not found");
      if (!squad.memberIds.includes(state.currentUserId)) {
        throw new ApiClientError("not_a_squad_member", "You are not in this squad");
      }
      return copy(state.squadInvitations.flatMap((invitation) => {
        if (invitation.view.squad.id !== squadId || invitation.status !== "pending") return [];
        const invitee = state.players.find((player) => player.id === invitation.inviteeId);
        if (!invitee) return [];
        return [{
          id: invitation.id,
          invitee: {
            id: invitee.id,
            displayName: invitee.displayName,
            avatarUrl: invitee.avatarUrl,
          },
          createdAt: invitation.view.createdAt,
        }];
      }));
    },

    async listSquadMembers(squadId) {
      const squad = state.squads.find((row) => row.id === squadId);
      if (!squad) throw new ApiClientError("squad_not_found", "Squad not found");
      if (!squad.memberIds.includes(state.currentUserId)) {
        throw new ApiClientError("not_a_squad_member", "You are not in this squad");
      }
      /**
       * **CV-165 reverses CV-156 here.** The rework filtered this list to honour an alert that
       * promised you would no longer see each other. That promise is gone, and this filter with
       * it: **a squad's member list is its membership**, and hiding a row you blocked is what made
       * the count disagree with CV-157's authoritative total.
       */
      return mockSquadMembers(state, squad, mvpAwardCounts());
    },

    async updateSquadMemberRole(squadId, userId, role) {
      const squad = state.squads.find((row) => row.id === squadId);
      if (!squad) throw new ApiClientError("squad_not_found", "Squad not found");
      if (squad.createdBy !== state.currentUserId) {
        throw new ApiClientError("forbidden", "Only the squad owner can change managers");
      }
      if (!squad.memberIds.includes(userId)) {
        throw new ApiClientError("not_found", "Squad member not found");
      }
      if (userId === squad.createdBy) {
        throw new ApiClientError("validation_failed", "The squad owner cannot be demoted");
      }
      squad.memberRoles ??= { [squad.createdBy]: "owner" };
      squad.memberRoles[userId] = role;
      return mockSquadMembers(state, squad, mvpAwardCounts());
    },

    async removeSquadMember(squadId, userId) {
      const squad = state.squads.find((row) => row.id === squadId);
      if (!squad) throw new ApiClientError("squad_not_found", "Squad not found");
      const actorRole = mockSquadRole(squad, state.currentUserId);
      const targetRole = mockSquadRole(squad, userId);
      if (actorRole === "member" || (actorRole === "manager" && targetRole !== "member")) {
        throw new ApiClientError("forbidden", "You cannot remove this squad member");
      }
      if (targetRole === "owner") {
        throw new ApiClientError("validation_failed", "Transfer ownership before removing the owner");
      }
      if (!squad.memberIds.includes(userId)) {
        throw new ApiClientError("not_found", "Squad member not found");
      }
      squad.memberIds = squad.memberIds.filter((id) => id !== userId);
      recordRecruitRewardExit(userId);
      if (squad.memberRoles) delete squad.memberRoles[userId];
      for (const match of state.matches) {
        if (match.squad.id !== squadId || !acceptsMatchActions(match.status)) continue;
        const removed = match.players.find((player) => player.userId === userId);
        if (!removed) continue;
        match.players = match.players.filter((player) => player.userId !== userId);
        if (removed.team !== null || removed.lineupSlot !== null) match.lineup.isStale = true;
        updated(match);
      }
      return mockSquadMembers(state, squad, mvpAwardCounts());
    },

    async listMyInvitations() {
      return state.squadInvitations
        .filter((invitation) => invitation.inviteeId === state.currentUserId
          && invitation.status === "pending")
        .flatMap((invitation) => {
          const squad = state.squads.find((candidate) => candidate.id === invitation.view.squad.id);
          if (!squad || squad.archivedAt !== null) return [];
          return [{
            ...copy(invitation.view),
            squad: {
              id: squad.id,
              name: squad.name,
              handle: squad.handle,
              crest: squad.crest ?? null,
              memberCount: squad.memberIds.length,
            },
          }];
        });
    },

    async respondToInvitation(invitationId, accept) {
      const invitation = state.squadInvitations.find((row) => row.id === invitationId);
      if (!invitation || invitation.inviteeId !== state.currentUserId) {
        throw new ApiClientError("not_found", "Invitation not found");
      }
      if (invitation.status !== "pending") {
        throw new ApiClientError("validation_failed", "You have already answered this invitation");
      }
      if (accept) {
        const squad = state.squads.find((row) => row.id === invitation.view.squad.id);
        if (!squad) {
          throw new ApiClientError("squad_not_found", "Squad not found");
        }
        if (squad.archivedAt !== null) {
          throw new ApiClientError("squad_archived", "This squad has been archived");
        }
        if (!squad.memberIds.includes(state.currentUserId)) {
          squad.memberIds.push(state.currentUserId);
          referralApi.qualify();
          squad.memberRoles ??= { [squad.createdBy]: "owner" };
          squad.memberRoles[state.currentUserId] = "member";
        }
      }
      invitation.status = accept ? "accepted" : "declined";
    },

    async joinSquad(squadId) {
      const squad = state.squads.find((candidate) => candidate.id === squadId);
      if (!squad) throw new ApiClientError("squad_not_found", "Squad not found");
      if (squad.archivedAt !== null) {
        throw new ApiClientError("squad_archived", "This squad has been archived");
      }
      if (squad.visibility === "private" && !squad.memberIds.includes(state.currentUserId)) {
        throw new ApiClientError("forbidden", "This squad is invite only");
      }
      if (!squad.memberIds.includes(state.currentUserId)) {
        squad.memberIds.push(state.currentUserId);
        referralApi.qualify();
        squad.memberRoles ??= { [squad.createdBy]: "owner" };
        squad.memberRoles[state.currentUserId] = "member";
      }
      return memberSquad(squad);
    },

    /**
     * Leaving, with the same transfer-or-cancel rule the server applies.
     *
     * **Mirrors `leaveSquad` in `apps/web/src/server/squad/leave.ts`**, and the two agree on
     * the case that matters: a match is handed to the most reliable confirmed player **who is
     * still in the squad**, or called off. A mock that transferred to anybody confirmed would
     * let a screen be built against behaviour production refuses — the `draft` drift CB-22
     * found, in a more expensive place.
     *
     * Reliability is not modelled here; the mock picks the first eligible member. That is a
     * declared difference rather than a disagreement: the *outcome shape* — transferred
     * versus cancelled — is what a screen renders, and which of several eligible members
     * inherits is not something any screen asserts.
     *
     * Drafts and finished matches are skipped, matching the server for the same two reasons:
     * an unpublished draft has no audience, and a played match is history.
     */
    async leaveSquad(squadId) {
      const squad = state.squads.find((candidate) => candidate.id === squadId);
      if (!squad) throw new ApiClientError("squad_not_found", "Squad not found");
      if (!squad.memberIds.includes(state.currentUserId)) {
        throw new ApiClientError("not_a_squad_member", "You are not in this squad");
      }

      squad.memberIds = squad.memberIds.filter((id) => id !== state.currentUserId);
      recordRecruitRewardExit(state.currentUserId);
      const remaining = new Set(squad.memberIds);

      /**
       * **CV-139. The succession rule, which this mock did not have at all.**
       *
       * Owner-reported as *"leaving a one member squad should delete the squad"*, and the report
       * came from the preview — because **the server has done this since CV-67 and the mock never
       * did**. `removeSquadMembershipLocked` archives a squad whose last member leaves, and every
       * discovery query filters `isNull(squads.archivedAt)`, so on the real API the squad stops
       * being searchable and joinable the moment it empties. Here it stayed fully alive: a
       * zero-member squad still listed in search, still offering a Join button.
       *
       * **Archived rather than removed from `state.squads`, because that is what the server
       * does and this file's whole contract is to agree with it.** Deleting the row is not
       * available to the server either — `matches.squadId` references it, and a played match is
       * history the brief says never moves when membership changes. An archived squad is
       * functionally gone: hidden from search, refused on join. What it is not is erased.
       *
       * The owner succession is mirrored for the same reason. `memberIds` order stands in for
       * the server's `joinedAt` ordering — a declared difference, like the reliability one
       * above: which specific member inherits is not something any screen asserts.
       */
      const successor = squad.memberIds[0];
      if (successor === undefined) {
        squad.archivedAt ??= state.now.toISOString();
        cancelCompetitionsForSquad(squadId);
      } else if (!squad.memberIds.includes(squad.createdBy)) {
        squad.createdBy = successor;
      }

      const transferred: LeaveSquadOutcome["transferred"] = [];
      const cancelled: LeaveSquadOutcome["cancelled"] = [];

      for (const match of state.matches) {
        if (match.squad.id !== squadId) continue;
        if (match.hostId !== state.currentUserId) continue;
        if (!acceptsMatchActions(match.status)) continue;

        const heir = match.players.find((player) =>
          player.userId !== null &&
          player.userId !== state.currentUserId &&
          remaining.has(player.userId) &&
          countsAsConfirmed(player));

        if (heir?.userId) {
          match.hostId = heir.userId;
          transferred.push({
            matchId: match.id,
            slug: match.slug,
            newHostName: heir.displayName,
          });
          updated(match);
          continue;
        }

        match.status = "cancelled";
        cancelled.push({
          matchId: match.id,
          slug: match.slug,
          reason: "The host left the squad and nobody else was confirmed to take it on.",
        });
        updated(match);
      }

      return { transferred, cancelled };
    },

    /**
     * Deleting your account — CV-57, anonymise in place.
     *
     * **Mirrors `deleteAccount` in `apps/web/src/server/account/delete.ts` on the three things
     * a screen can observe**: the identity is tombstoned rather than removed, hosted matches
     * that have not happened transfer or are cancelled, and the person leaves the roster of
     * every future match while finished rosters keep them.
     *
     * **The heir must still have an account, which is the blocker Codex New found.** Anonymising
     * leaves roster and membership rows in place, so a tombstone still looks confirmed and still
     * looks like a member; a mock that let one inherit would let a screen be built against
     * behaviour production refuses. `deletedUserIds` is how this mock knows, standing in for the
     * server's `accounts` row.
     *
     * Reliability is not modelled, as in `leaveSquad`: which eligible member inherits is not
     * something a screen asserts, only whether one did.
     */
    async deleteAccount(input = { organizerFixtures: [] }) {
      const me = state.currentUserId;
      const transferred: DeleteAccountOutcome["transferred"] = [];
      const cancelled: DeleteAccountOutcome["cancelled"] = [];
      const organizerResolutions = new Map(input.organizerFixtures.map((entry) => [entry.matchId, entry]));
      const cancelledCompetitionFixtureIds = new Set<string>();

      // A competition has no successor organiser seat. Cancelling only one fixture or handing it
      // to a squad would strand every later round, so mirror the server's terminal competition
      // lifecycle and preserve only fixtures with a reported result.
      for (const row of competitions) {
        if (row.organizerUserId !== me || row.competition.status === "finished" ||
            row.competition.status === "cancelled") continue;
        row.competition.status = "cancelled";
        const unplayed = row.fixtures.filter((fixture) => fixture.result === null);
        row.fixtures = row.fixtures.filter((fixture) => fixture.result !== null);
        for (const fixture of unplayed) {
          cancelledCompetitionFixtureIds.add(fixture.matchId);
          organizerResolutions.delete(fixture.matchId);
          const match = state.matches.find((candidate) => candidate.id === fixture.matchId);
          if (match) match.status = "cancelled";
          cancelled.push({
            matchId: fixture.matchId,
            slug: fixture.slug,
            venueName: fixture.venueName,
            reason: "The organiser deleted their account and the fixture was called off.",
          });
        }
      }

      for (const match of state.matches) {
        if (cancelledCompetitionFixtureIds.has(match.id)) continue;
        if (match.hostId !== me) continue;
        if (!acceptsMatchActions(match.status) && !(match.organizerId === me && match.status === "draft")) {
          continue;
        }

        if (match.organizerId === me) {
          const resolution = organizerResolutions.get(match.id);
          const accepted = [
            ...(match.homeSquadResponse?.status === "accepted" && match.homeSquadResponse.respondedAt
              ? [{ squadId: match.squad.id, at: match.homeSquadResponse.respondedAt }]
              : []),
            ...(match.awaySquad && match.opponentResponse?.status === "accepted" && match.opponentResponse.respondedAt
              ? [{ squadId: match.awaySquad.id, at: match.opponentResponse.respondedAt }]
              : []),
          ].sort((left, right) => left.at.localeCompare(right.at));
          const homeSquad = state.squads.find((squad) => squad.id === match.squad.id);
          const awaySquad = match.awaySquad
            ? state.squads.find((squad) => squad.id === match.awaySquad?.id)
            : undefined;
          const participantsAvailable = Boolean(
            homeSquad && homeSquad.archivedAt === null && homeSquad.suspendedAt == null &&
            awaySquad && awaySquad.archivedAt === null && awaySquad.suspendedAt == null,
          );
          const targetSquadId = !participantsAvailable || resolution?.action === "cancel"
            ? null
            : resolution?.action === "handover"
              ? resolution.squadId
              : accepted[0]?.squadId ?? null;
          if (targetSquadId !== null && !accepted.some((entry) => entry.squadId === targetSquadId)) {
            throw new ApiClientError("validation_failed", "A fixture can only be handed to a squad that accepted it");
          }

          const targetSquad = targetSquadId === null
            ? undefined
            : state.squads.find((squad) => squad.id === targetSquadId);
          const controllerId = targetSquad?.memberIds.find((userId) => {
            const role = mockSquadRole(targetSquad, userId);
            return userId !== me && !state.deletedUserIds.includes(userId) &&
              (role === "owner" || role === "manager");
          });
          if (targetSquadId !== null && !controllerId) {
            throw new ApiClientError("validation_failed", "The accepting squad has nobody who can take the fixture");
          }

          if (targetSquad && controllerId) {
            if (match.awaySquad?.id === targetSquad.id) {
              const oldHome = match.squad;
              const oldHomeResponse = match.homeSquadResponse;
              match.squad = match.awaySquad;
              match.awaySquad = oldHome;
              match.homeSquadResponse = null;
              match.opponentResponse = oldHomeResponse;
              if (match.squadMatchSettings) {
                const settings = match.squadMatchSettings;
                match.squadMatchSettings = {
                  ...settings,
                  homeMinPlayers: settings.awayMinPlayers ?? settings.homeMinPlayers,
                  awayMinPlayers: settings.homeMinPlayers,
                  homeConfirmed: settings.awayConfirmed,
                  awayConfirmed: settings.homeConfirmed,
                  homeSharesLineup: settings.awaySharesLineup,
                  awaySharesLineup: settings.homeSharesLineup,
                };
              }
            } else {
              match.homeSquadResponse = null;
            }
            match.organizerId = null;
            match.hostId = controllerId;
            if (match.status === "draft") match.status = "filling";
            const controller = state.players.find((player) => player.id === controllerId);
            transferred.push({
              matchId: match.id,
              slug: match.slug,
              venueName: match.venue.name,
              newHostName: controller?.displayName ?? "A squad manager",
            });
            organizerResolutions.delete(match.id);
            updated(match);
            continue;
          }

          match.status = "cancelled";
          cancelled.push({
            matchId: match.id,
            slug: match.slug,
            venueName: match.venue.name,
            reason: "The organiser deleted their account and the fixture was called off.",
          });
          organizerResolutions.delete(match.id);
          updated(match);
          continue;
        }

        const heir = match.players.find((player) =>
          player.userId !== null &&
          player.userId !== me &&
          !state.deletedUserIds.includes(player.userId) &&
          // `match.squad` carries only id and name, so membership is asked of the squad itself
          // — the same constraint the server applies, and the reason `leaveSquad` above filters
          // on `remaining` rather than on the roster alone.
          (state.squads.find((squad) => squad.id === match.squad.id)?.memberIds ?? [])
            .includes(player.userId) &&
          countsAsConfirmed(player));

        if (heir?.userId) {
          match.hostId = heir.userId;
          transferred.push({
            matchId: match.id,
            slug: match.slug,
            venueName: match.venue.name,
            newHostName: heir.displayName,
          });
          updated(match);
          continue;
        }

        match.status = "cancelled";
        cancelled.push({
          matchId: match.id,
          slug: match.slug,
          venueName: match.venue.name,
          reason: "The host deleted their account and nobody was eligible to take it on.",
        });
        updated(match);
      }

      if (organizerResolutions.size > 0) {
        throw new ApiClientError("validation_failed", "An organiser-fixture choice named an unavailable fixture");
      }

      // Mirrors the server transaction: an offer to an identity that is being tombstoned no
      // longer occupies the fixture's single handover slot. Keep this after every validation
      // that can reject deletion: unlike the database transaction, this in-memory mock has no
      // rollback, so clearing it earlier would consume the offer on a failed deletion.
      // Accepted organiser seats are a separate lifecycle and are intentionally untouched.
      for (const [matchId, offeredUserId] of Object.entries(organizerOffers)) {
        if (offeredUserId === me) delete organizerOffers[matchId];
      }

      // Leaves every future roster; finished ones keep the row, which is the whole argument
      // for anonymising over hard delete.
      for (const match of state.matches) {
        if (!acceptsMatchActions(match.status)) continue;
        match.players = match.players.filter((player) => player.userId !== me);
        updated(absorbLegacyWaitlist(match));
      }

      // Pending invitations addressed to the deleted identity are terminal in production too.
      // Invitations they sent stay pending: those requests belong to the squad, not its sender.
      for (const invitation of state.squadInvitations) {
        if (invitation.inviteeId === me && invitation.status === "pending") {
          invitation.status = "declined";
        }
      }

      state.deletedUserIds.push(me);
      recordRecruitRewardExit(me);
      state.lineupPreferences = state.lineupPreferences?.filter(row => row.userId !== me);
      return { transferred, cancelled };
    },

    listPushTokens() {
      return copy(state.pushTokens);
    },

    listRatings() {
      return copy(state.ratings.map(({ submittedAt: _submittedAt, ...row }) => row));
    },

    listLineupNotifications() {
      return copy(state.lineupNotifications ?? []);
    },
  };
}
