import { ratingAdjustmentSchema } from "./rating/lateness-audit";
/**
 * API contract — the single interface both front ends and the server code against.
 *
 * FROZEN FILE unless the owner explicitly authorizes a contract pass. Gate 2 moderation
 * shapes and routes were authorized on 2026-08-22; the CV-135 `popularSquads` route was
 * authorized on 2026-08-25; unrelated widening remains frozen.
 *
 * Wire format note: all timestamps cross the wire as ISO-8601 strings, never Date
 * objects. Parse at the boundary. (The pure functions in `@campus-ball/shared/reliability`
 * take real `Date`s — convert when you call them.)
 */

import { z } from "zod";
import { CURRENT_ONBOARDING_VERSION } from "./config";
import {
  ATTENDANCE,
  CREST_COLOUR,
  MATCH_RESULT_OUTCOME,
  MATCH_STATUS,
  MIN_MVP_BALLOTS,
  MIN_RATERS_TO_APPLY,
  PLAYER_SOURCE,
  POSITION,
  PROFILE_VISIBILITY,
  RELIABILITY_BADGE,
  ROLE_KIND,
  RSVP,
  SQUAD_CREST,
  SQUAD_ROLE,
  SQUAD_VISIBILITY,
  TEAM,
  TEAM_MODE,
} from "./types";

const id = z.uuid();
const isoDateTime = z.iso.datetime();
export const achievementBadgeSchema = z.enum(['founder', 'recruiter']);
export const recruitingProfileSchema = z.object({
  code: z.string().nullable(), qualifiedCount: z.number().int().nonnegative(),
  latenessLost: z.number().nonnegative(), restored: z.number().nonnegative(), banked: z.number().nonnegative(),
  earnedBadges: z.array(achievementBadgeSchema),
  invitesToNextRating: z.number().int().positive().nullable().optional(),
  targetRating: z.number().int().nullable().optional(),
  invitesToRecoverAll: z.number().int().nonnegative().optional(),
  latestDeductionId: z.uuid().nullable().optional(),
  unseenLateness: z.boolean().optional(),
});

/* ------------------------------------------------------------------ *
 * Entities
 * ------------------------------------------------------------------ */

export const venueSchema = z.object({
  id,
  name: z.string(),
  area: z.string(),
  lat: z.number(),
  lng: z.number(),
  checkinRadiusM: z.number().int().positive(),
  /**
   * **Squad pitches — owner, 2026-09-28.** Null or absent is a Recommended (curated) venue; a squad
   * id is a pitch a member added for that squad. All four fields are optional so builds 19
   * and 20 keep parsing the list, and the server can ship before or after the app.
   */
  squadId: id.nullable().optional(),
  addedByName: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  pitchCount: z.number().int().min(1).max(12).nullable().optional(),
});
export type Venue = z.infer<typeof venueSchema>;

/** #319: squad management metadata is separate from the backwards-compatible picker shape. */
export const squadVenueSchema = venueSchema.extend({
  addedByDisplayName: z.string().nullable(),
  canRemove: z.boolean(),
});
export type SquadVenue = z.infer<typeof squadVenueSchema>;

/** `POST /api/squads/:id/venues`: any active squad member can add a pitch. */
export const createSquadVenueInput = z.object({
  name: z.string().trim().min(2).max(60),
  notes: z.string().trim().max(200).nullable().optional(),
  pitchCount: z.number().int().min(1).max(12).nullable().optional(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  /** How the location was chosen: standing on the pitch, or a pin on the map page. */
  source: z.enum(["here", "pin"]),
  /** Create even though an existing venue is within 150 m (the app asked first). */
  confirmNearby: z.boolean().optional(),
});
export type CreateSquadVenueInput = z.infer<typeof createSquadVenueInput>;

/** #321: absent arrivedAt preserves older vouch clients with a planned-arrival default. */
export const vouchAttendanceInput = z.object({ arrivedAt: isoDateTime.optional() });
export type VouchAttendanceInput = z.infer<typeof vouchAttendanceInput>;
export const correctVouchedArrivalInput = vouchAttendanceInput.required({ arrivedAt: true });

export const SOCIAL_PLATFORM = ["snapchat", "instagram", "x", "other"] as const;
export const socialPlatformSchema = z.preprocess(
  (value) => value === undefined || value === null ? "snapchat" : value,
  z.enum(SOCIAL_PLATFORM).optional(),
);
export type SocialPlatform = z.infer<typeof socialPlatformSchema>;

export const playerSummarySchema = z.object({
  displayedBadge: achievementBadgeSchema.nullable().optional(),
  id,
  displayName: z.string(),
  /**
   * Optional football nickname. Match and formation labels prefer it over the account name.
   * Explicit owner amendment, 2026-08-22: this corrects the earlier one-name interpretation.
   */
  nickname: z.string().nullable().default(null),
  avatarUrl: z.string().nullable(),
  snapHandle: z.string().nullable(),
  /** Missing/null is the legacy Snapchat meaning; Build 20 can name another platform. */
  socialPlatform: socialPlatformSchema,
  positions: z.array(z.enum(POSITION)),
  jerseyNo: z.number().int().nullable(),
  /** Rounded for display. Null until the viewer is allowed to see it. */
  rating: z.number().int().nullable(),
  isProvisional: z.boolean(),
  matchesPlayed: z.number().int().nonnegative(),
  /** Revealed match MVP awards. Optional/default-zero keeps old-server payloads compatible. */
  mvpAwards: z.preprocess(
    (value) => value === undefined ? 0 : value,
    z.number().int().nonnegative().optional(),
  ),
  badge: z.enum(RELIABILITY_BADGE),
  /** 0–1. Null for players with no completed matches yet. */
  showRate: z.number().nullable(),
  /** Median minutes relative to kickoff; negative is early. Null with no data. */
  punctualityMinutes: z.number().nullable(),
  /**
   * Whether this player signed up before the founding-member cutoff — CV-110, eighth amendment,
   * owner-authorised 2026-08-24.
   *
   * **A boolean rather than the date, deliberately.** The server compares `profiles.created_at`
   * to its own configured cutoff and sends the answer; the client never learns the date. That is
   * what makes the cutoff movable after release — it becomes a server env value beside
   * `CHECKIN_GEOFENCE_BYPASS`, a redeploy rather than an App Store submission. A constant in
   * shared config or an `EXPO_PUBLIC_*` variable would both be baked into the binary.
   *
   * **Defaulted false so an older server cannot light the badge for everyone.** A payload without
   * the field parses to `false`, which is the safe direction: a badge that appears late is merely
   * late, while one that appears on people who did not earn it is wrong about them.
   */
  isFoundingMember: z.boolean().default(false),
  /**
   * When this player's founding badge was revealed to them — CV-111, ninth amendment,
   * owner-authorised 2026-08-24. Null until it happens.
   *
   * **A timestamp, not a boolean, and set by the server.** The owner's rule is that the badge
   * stays invisible until a founding member has completed a check-in, at which point a one-time
   * popup announces it. A client-held flag would re-fire that popup on a second device and — the
   * worse failure — read as "never shown" after a reinstall, permanently hiding a badge the
   * person had already earned. A server timestamp is correct across devices by construction.
   *
   * **Deliberately not derived from `matchesPlayed`**, which advances when a match *settles*
   * rather than when somebody checks in, so a client watching it go 0→1 would stay false through
   * the entire match the reveal exists for.
   */
  ogBadgeRevealedAt: z.string().datetime().nullable().default(null),
});
export type PlayerSummary = z.infer<typeof playerSummarySchema>;

/** The two mutually exclusive product surfaces backed by one signed-in account. */
export const APP_MODE = ["playing", "organizing"] as const;
export const appModeSchema = z.enum(APP_MODE);
export type AppMode = z.infer<typeof appModeSchema>;

export const NOTIFICATION_CATEGORY = [
  "match_calls", "check_in", "squad_reach", "results", "squad_admin", "required_service",
] as const;
export const notificationCategorySchema = z.enum(NOTIFICATION_CATEGORY);
export type NotificationCategory = z.infer<typeof notificationCategorySchema>;

/** Private account shape. Notification preferences never belong on another player's card. */
export const myProfileSchema = playerSummarySchema.extend({
  recruiting: recruitingProfileSchema.optional(),
  /** Private preference; omitted by older servers means on. */
  showDayRating: z.boolean().optional(),
  supportsSquadMatchSettings: z.preprocess(value => value === undefined ? false : value, z.boolean().optional()),
  lineupViewMode: z.preprocess(value => value === undefined ? "both" : value, z.enum(["both", "ours"]).optional()),
  lineupViewRevision: z.number().int().nonnegative().optional(),
  matchNotificationsEnabled: z.boolean(),
  matchCallsNotificationsEnabled: z.boolean().default(true),
  checkInNotificationsEnabled: z.boolean().default(true),
  squadReachNotificationsEnabled: z.boolean().default(true),
  resultsNotificationsEnabled: z.boolean().default(true),
  squadAdminNotificationsEnabled: z.boolean().default(true),
  /** Private, global consent. Older servers are safely interpreted as opted out. */
  allowCrossSquadRatings: z.boolean().default(false),
  /** Private account setting. Public player cards must not reveal it. */
  visibility: z.enum(PROFILE_VISIBILITY),
  /** Private first-run state. Never expose it on PlayerSummary or roster surfaces. */
  onboardingVersion: z.number().int().nonnegative(),
  /** Stored by the server; an older response safely means the existing playing experience. */
  appMode: z.preprocess(value => value === undefined ? "playing" : value, appModeSchema.optional()),
  /** Missing means an older server that cannot persist the answer, so never force its client prompt. */
  appModeChosen: z.preprocess(value => value === undefined ? true : value, z.boolean().optional()),
  /** New app-mode clients may always choose either surface. */
  canOrganize: z.preprocess(value => value === undefined ? false : value, z.boolean().optional()),
});
export type MyProfile = z.infer<typeof myProfileSchema>;

/** A saved pitch location: one role line and a stable one-based place within it. */
export const lineupSlotSchema = z.object({
  position: z.enum(POSITION),
  ordinal: z.number().int().positive(),
});
export type LineupSlot = z.infer<typeof lineupSlotSchema>;

/** Match-specific shirt colours chosen by a lineup editor. */
export const TEAM_COLOUR = ["green", "white", "blue", "red", "yellow", "black"] as const;
export const teamColourSchema = z.enum(TEAM_COLOUR);
export type TeamColour = z.infer<typeof teamColourSchema>;
export const teamColoursSchema = z.object({ a: teamColourSchema, b: teamColourSchema }).refine(
  (colours) => colours.a !== colours.b,
  { message: "Teams must use different colours" },
);
export type TeamColours = z.infer<typeof teamColoursSchema>;

export const matchPlayerSchema = z.object({
  displayedBadge: achievementBadgeSchema.nullable().optional(),
  id,
  /** Persisted home/away identity for squad matches; null for legacy and ordinary matches. */
  squadId: z.preprocess(
    (value) => value === undefined ? null : value,
    id.nullable().optional(),
  ),
  /** Null for guests and host-added players who have no account yet. */
  userId: id.nullable(),
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
  rsvp: z.enum(RSVP),
  rsvpAt: isoDateTime,
  firstCommittedAt: isoDateTime.nullable().optional(),
  commitment: z.enum(["before_kickoff", "walk_in", "unknown"]).optional(),
  arrangedArrivalAt: isoDateTime.nullable().optional(),
  addedAfterFullTimeAt: isoDateTime.nullable().optional(),
  arrivalExcused: z.boolean().optional(),
  source: z.enum(PLAYER_SOURCE),
  /** False until a host approves a web guest. Unverified never count as confirmed. */
  isVerified: z.boolean(),
  checkedInAt: isoDateTime.nullable(),
  /**
   * **"On my way", and when it was said — #273, under the owner's contract pass of 2026-10-18,
   * authorized for this feature only.**
   *
   * Both `optional()` with an `undefined`-to-`null` preprocess, which is what makes this additive:
   * a build-20 phone parsing a response from a server that predates these fields, or a newer
   * client reading an older payload, both see `null` and show nothing rather than failing the
   * whole match payload on a missing key.
   *
   * Two fields rather than one computed arrival instant, because the squad is shown the answer the
   * player gave — "On my way · 10 min" — and a single expiry timestamp can say when a promise ran
   * out but not what was promised. The screen needs both to show the promise, the time left, or
   * that it lapsed.
   */
  onMyWayAt: z.preprocess(value => value === undefined ? null : value, isoDateTime.nullable().optional()),
  onMyWayEtaMin: z.preprocess(
    value => value === undefined ? null : value,
    z.union([z.literal(5), z.literal(10), z.literal(20)]).nullable().optional(),
  ),
  attendance: z.enum(ATTENDANCE),
  /** Server-stated attendance repair actions; absent on older servers keeps the legacy fallback. */
  canVouchAttendance: z.boolean().optional(),
  canUndoAttendanceVouch: z.boolean().optional(),
  canCorrectVouchAttendance: z.boolean().optional(),
  /** Present only while this player's current attendance was established by a vouch. */
  attendanceVouchedBy: z.object({
    userId: id,
    displayName: z.string(),
    at: isoDateTime.optional(),
  }).nullable().optional(),
  team: z.enum(TEAM).nullable(),
  lineupSlot: lineupSlotSchema.nullable(),
  badge: z.enum(RELIABILITY_BADGE),
  /** Rounded display rating. Older cached match payloads may omit it; the lineup falls back to 80. */
  rating: z.number().int().nullable().optional(),
  /** Squad shirt number for the back of the lineup jersey. */
  jerseyNo: z.number().int().nullable().optional(),
  /** Ordered primary and secondary preferences; independent from the assigned lineup slot. */
  preferredPositions: z.array(z.enum(POSITION)).max(2).optional(),
  /** Viewer-relative presentation capability; absence from an older payload means unavailable. */
  showAsRatingCandidateToViewer: z.preprocess(
    (value) => value === undefined ? false : value,
    z.boolean().optional(),
  ),
  /** Viewer-safe MVP ballot candidate. The write service remains authoritative. */
  showAsMvpCandidateToViewer: z.preprocess(
    (value) => value === undefined ? false : value,
    z.boolean().optional(),
  ),
}).refine((player) => (player.team === null) === (player.lineupSlot === null), {
  message: "Team and lineup slot must be assigned together",
});
export type MatchPlayer = z.infer<typeof matchPlayerSchema>;

/** Privacy-minimal row from a squad sheet that its controllers chose to share with an organiser. */
export const organizerTeamSheetPlayerSchema = z.object({
  displayName: z.string(),
  jerseyNo: z.number().int().nullable(),
  team: z.enum(TEAM).nullable(),
  lineupSlot: lineupSlotSchema.nullable(),
});
export type OrganizerTeamSheetPlayer = z.infer<typeof organizerTeamSheetPlayerSchema>;

export const matchRoleSchema = z.object({
  kind: z.enum(ROLE_KIND),
  /** A match cannot lock while a required role is unclaimed. */
  isRequired: z.boolean(),
  claimedBy: z
    .object({ id, displayName: z.string() })
    .nullable(),
});
export type MatchRole = z.infer<typeof matchRoleSchema>;

export const matchCountsSchema = z.object({
  /** Verified players with rsvp `in` or `conditional`. This is the headline number. */
  confirmed: z.number().int().nonnegative(),
  comingLater: z.number().int().nonnegative().optional(),
  /** Web guests awaiting host approval. Displayed separately, never folded in. */
  guestsPending: z.number().int().nonnegative(),
  /** Sum of individual show rates over confirmed players. Null before any history. */
  expectedTurnout: z.number().nullable(),
  checkedIn: z.number().int().nonnegative(),
  /**
   * **Players recorded as there — checked in, or marked present or late.** #279 fix 1.
   *
   * `checkedIn` counts taps at the pitch only, so a match whose attendance was recorded by the
   * host, a vouch or attendance repair reads as unplayed from `checkedIn` alone. Home used to
   * learn this by fetching every match's full detail and scanning `players`; this count lets the
   * summary answer the same question. It is counted over **the same rows the detail carries as
   * `players`**, with the same rule, so a summary and its own detail always agree.
   *
   * Optional: a server older than this field omits it, and builds older than it ignore it.
   */
  attended: z.number().int().nonnegative().optional(),
});
export type MatchCounts = z.infer<typeof matchCountsSchema>;

export const squadLineupViewSchema = z.object({
  mode: z.enum(["both", "ours"]), visibleHome: z.boolean(), visibleAway: z.boolean(),
});

export const matchResultSchema = z.object({
  status: z.enum(["unreported", "pending", "disputed", "final", "closed_unreported"]),
  reportClosesAt: isoDateTime,
  revision: z.number().int().nonnegative(),
  outcome: z.enum(MATCH_RESULT_OUTCOME).nullable(),
  /** Which side failed to field a team; `both` deliberately carries no winner. */
  forfeitedSide: z.preprocess(value => value === undefined ? null : value,
    z.enum(["home", "away", "both"]).nullable().optional()),
  homeScore: z.number().int().min(0).max(99).nullable(),
  awayScore: z.number().int().min(0).max(99).nullable(),
  reportedAt: isoDateTime.nullable(),
  challengeClosesAt: isoDateTime.nullable(),
  /** Viewer-independent deadline fact for disputed copy; old servers default to closed. */
  disputeWindowOpen: z.preprocess(value => value === undefined ? false : value, z.boolean().optional()),
  /** Server-stated because a client cannot infer which side a dual-squad controller represented. */
  disputedBySide: z.preprocess(
    value => value === undefined ? null : value,
    z.enum(["home", "away"]).nullable().optional(),
  ),
  /** Server-stated kickoff fact used to lead with the walkover option. */
  forfeitSuggestedFor: z.preprocess(value => value === undefined ? [] : value,
    z.array(z.enum(["home", "away"])).optional()),
});
export type MatchResult = z.infer<typeof matchResultSchema>;

/** A settled fact safe for a public match page; contested state and audit timing stay private. */
export const publicMatchResultSchema = z.object({
  status: z.literal("final"),
  /** Match identities, independent of whether either squad accepts public guest requests. */
  homeName: z.preprocess(value => value === undefined ? null : value, z.string().nullable().optional()),
  awayName: z.preprocess(value => value === undefined ? null : value, z.string().nullable().optional()),
  outcome: z.enum(MATCH_RESULT_OUTCOME).nullable(),
  forfeitedSide: z.preprocess(value => value === undefined ? null : value,
    z.enum(["home", "away", "both"]).nullable().optional()),
  homeScore: z.number().int().min(0).max(99).nullable(),
  awayScore: z.number().int().min(0).max(99).nullable(),
}).refine(value => (value.homeScore === null) === (value.awayScore === null), {
  message: "A public result carries both scores or neither",
}).refine(value => value.outcome !== null || value.forfeitedSide === "both", {
  message: "A public result without a winner must be a double forfeit",
});
export type PublicMatchResult = z.infer<typeof publicMatchResultSchema>;

/**
 * **A crest is a shape and two colours, so the contract carries it as one thing.**
 *
 * Three sibling fields would have been three chances for a squad to hold a shape with no colours,
 * or colours with no shape. Nesting makes that unrepresentable: the whole crest is present or the
 * whole crest is `null`, which is also the state every squad that predates this feature is in.
 *
 * It also cost nothing to adopt — every consumer already handled `crest: null`, so widening the
 * shape behind that null touched no fixture.
 */
export const squadCrestSchema = z.object({
  id: z.enum(SQUAD_CREST),
  primary: z.enum(CREST_COLOUR),
  secondary: z.enum(CREST_COLOUR),
});
export type SquadCrestChoice = z.infer<typeof squadCrestSchema>;

export const competitionFormatSchema = z.enum(["league", "knockout"]);
export type CompetitionFormat = z.infer<typeof competitionFormatSchema>;

export const competitionEntrySchema = z.object({
  squadId: id,
  squadName: z.string().min(1),
  /** Additive: clients and servers predating competition crests read a missing field as initials. */
  crest: squadCrestSchema.nullable().default(null),
  seed: z.number().int().positive(),
  status: z.enum(["invited", "accepted", "declined"]),
});
export type CompetitionEntry = z.infer<typeof competitionEntrySchema>;

export const competitionSchema = z.object({
  id,
  name: z.string().min(2).max(60),
  format: competitionFormatSchema,
  status: z.enum(["inviting", "scheduled", "in_play", "finished", "cancelled"]),
  /** Additive so an older server still renders the status without progress. */
  progress: z.object({
    completed: z.number().int().nonnegative(),
    total: z.number().int().nonnegative(),
  }).optional(),
  entries: z.array(competitionEntrySchema),
});
export type Competition = z.infer<typeof competitionSchema>;

export const competitionFixtureSchema = z.object({
  matchId: id,
  slug: z.string().min(1),
  round: z.number().int().positive(),
  homeSquadId: id,
  awaySquadId: id,
  kickoffAt: isoDateTime,
  venueName: z.string().min(1),
  result: matchResultSchema.nullable(),
  counted: z.boolean(),
  tiebreakWinnerSquadId: id.nullable(),
}).superRefine((fixture, context) => {
  if (fixture.homeSquadId === fixture.awaySquadId) {
    context.addIssue({ code: "custom", message: "A competition fixture needs two squads" });
  }
  if (fixture.tiebreakWinnerSquadId !== null) {
    if (fixture.tiebreakWinnerSquadId !== fixture.homeSquadId && fixture.tiebreakWinnerSquadId !== fixture.awaySquadId) {
      context.addIssue({ code: "custom", message: "The tiebreak winner must be in the fixture" });
    }
    if (fixture.result?.outcome !== "draw") {
      context.addIssue({ code: "custom", message: "Only a drawn fixture can have a tiebreak winner" });
    }
  }
});
export type CompetitionFixture = z.infer<typeof competitionFixtureSchema>;

export const leagueTableRowSchema = z.object({
  position: z.number().int().positive(),
  squadId: id,
  squadName: z.string().min(1),
  played: z.number().int().nonnegative(),
  won: z.number().int().nonnegative(),
  drawn: z.number().int().nonnegative(),
  lost: z.number().int().nonnegative(),
  goalsFor: z.number().int().nonnegative(),
  goalsAgainst: z.number().int().nonnegative(),
  goalDifference: z.number().int(),
  points: z.number().int().nonnegative(),
});
export type LeagueTableRow = z.infer<typeof leagueTableRowSchema>;

export const knockoutSideSchema = z.object({
  squadId: id,
  squadName: z.string().min(1),
  seed: z.number().int().positive(),
});
export type KnockoutSide = z.infer<typeof knockoutSideSchema>;

export const knockoutRoundSchema = z.object({
  round: z.number().int().positive(),
  name: z.string().min(1),
  ties: z.array(z.object({
    home: knockoutSideSchema.nullable(),
    away: knockoutSideSchema.nullable(),
    matchId: id.nullable(),
    winnerSquadId: id.nullable(),
  })),
});
export type KnockoutRound = z.infer<typeof knockoutRoundSchema>;

export const competitionDetailSchema = z.object({
  competition: competitionSchema,
  fixtures: z.array(competitionFixtureSchema),
  viewer: z.object({ isOrganizer: z.boolean() }),
  table: z.array(leagueTableRowSchema).optional(),
  bracket: z.array(knockoutRoundSchema).optional(),
  /**
   * **Entered squads' pitches, for the organiser — squad pitches review (2026-09-29).** A neutral organiser
   * belongs to none of the squads, so `GET /api/venues` cannot show their pitches, yet scheduling accepts
   * them. Sent to the organiser only; optional so older servers and clients keep parsing.
   */
  venues: z.array(venueSchema).optional(),
});
export type CompetitionDetail = z.infer<typeof competitionDetailSchema>;

/** Viewer-relative state. Lets the UI render without re-deriving permissions. */
export const matchViewerSchema = z.object({
  /** Durable read context, not the expiring invitation-answer capability. */
  viewerSquadId: z.preprocess(value => value === undefined ? null : value, id.nullable().optional()),
  sideSelectionNeeded: z.boolean().optional(),
  /** Feed/Home uses the same resolved choice as detail, without one preference request per card. */
  lineupView: z.preprocess(value => value === undefined ? null : value, squadLineupViewSchema.nullable().optional()),
  lineupPreferenceRevision: z.number().int().nonnegative().nullable().optional(),
  isHost: z.boolean(),
  /** Additive squad-match capabilities. Older servers safely parse as false. */
  canManageMatch: z.preprocess(
    (value) => value === undefined ? false : value,
    z.boolean().optional(),
  ),
  /** Additive: older servers omit it and new clients hide the action. */
  canEndMatch: z.preprocess(
    (value) => value === undefined ? false : value,
    z.boolean().optional(),
  ),
  canCancelMatch: z.preprocess(
    (value) => value === undefined ? false : value,
    z.boolean().optional(),
  ),
  canUndoFullTime: z.boolean().optional(),
  canMarkNotPlayed: z.boolean().optional(),
  canUndoNotPlayed: z.boolean().optional(),
  canRemoveFromHistory: z.boolean().optional(),
  historyRemovalAvailableAt: isoDateTime.nullable().optional(),
  /** Caller or active owner/manager who may decide the pending guests visible to this viewer. */
  canManageGuests: z.preprocess(
    (value) => value === undefined ? false : value,
    z.boolean().optional(),
  ),
  canAddPlayer: z.boolean().optional(),
  isOrganizer: z.preprocess(
    (value) => value === undefined ? false : value,
    z.boolean().optional(),
  ),
  canOfferOrganizer: z.preprocess(
    (value) => value === undefined ? false : value,
    z.boolean().optional(),
  ),
  canAcceptOrganizerOffer: z.preprocess(
    (value) => value === undefined ? false : value,
    z.boolean().optional(),
  ),
  canStepDownOrganizer: z.preprocess(
    (value) => value === undefined ? false : value,
    z.boolean().optional(),
  ),
  canRespondForHomeSquad: z.preprocess(
    (value) => value === undefined ? false : value,
    z.boolean().optional(),
  ),
  canRespondForAwaySquad: z.preprocess(
    (value) => value === undefined ? false : value,
    z.boolean().optional(),
  ),
  canConvertToInSquad: z.preprocess(
    (value) => value === undefined ? false : value,
    z.boolean().optional(),
  ),
  /** Server-owned filling nudge capability; absent on older servers means unavailable. */
  canRemindSquad: z.preprocess(
    (value) => value === undefined ? false : value,
    z.boolean().optional(),
  ),
  /** May ask one unanswered member about this match; each target has an independent cooldown. */
  canPingSquadMember: z.preprocess(
    (value) => value === undefined ? false : value,
    z.boolean().optional(),
  ),
  remindSquadId: z.preprocess(
    (value) => value === undefined ? null : value,
    id.nullable().optional(),
  ),
  remindSquadAvailableAt: z.preprocess(
    (value) => value === undefined ? null : value,
    isoDateTime.nullable().optional(),
  ),
  /** Slice 1: a current home controller may file the first result before its deadline. */
  canReportResult: z.preprocess(
    (value) => value === undefined ? false : value,
    z.boolean().optional(),
  ),
  /** Slice 2: server-stated result transitions; clients do not recreate side or deadline rules. */
  canCorrectResult: z.preprocess(
    (value) => value === undefined ? false : value,
    z.boolean().optional(),
  ),
  canDisputeResult: z.preprocess(
    (value) => value === undefined ? false : value,
    z.boolean().optional(),
  ),
  canWithdrawResultDispute: z.preprocess(
    (value) => value === undefined ? false : value,
    z.boolean().optional(),
  ),
  /** Match hosts, squad owners, and squad managers may create or revise the lineup. */
  canEditLineup: z.boolean().optional(),
  rsvp: z.enum(RSVP).nullable(),
  /** Confirmed and represented by a released lineup, but not currently assigned to the pitch. */
  isOnBench: z.boolean().optional(),
  canCheckIn: z.boolean(),
  hasCheckedIn: z.boolean(),
  canRate: z.boolean(),
  /**
   * **Whether this viewer has already rated anybody in this match — CV-131, owner-authorised
   * 2026-08-25.**
   *
   * `canRate` is the *window*: status, reveal time, and whether the viewer checked in. It stays
   * true after somebody has rated, which is correct for the rating screen and useless for a
   * prompt — Home needs to stop asking once the answer is given, and had no way to know.
   *
   * **On the summary rather than only the detail**, because the prompt lives on Home, which reads
   * summaries. `ratingsGiven` already carries this information on `MatchDetail` and cannot serve
   * it: fetching a detail per recent match to render one line would be a request per card.
   *
   * **Optional, and deliberately without a zod `.default()`.** A default makes the *output* type
   * required, which would force every fixture in three packages to restate a field they do not
   * care about — churn that teaches nothing. Absent therefore reads as "this server does not
   * say", and a consumer treats that as not-yet-rated: an older server produces a prompt that
   * appears when it should not, rather than one that hides a match nobody has rated. The person
   * who has already rated simply finds the screen filled in.
   */
  hasRatedTeammates: z.boolean().optional(),
  /** Viewer-only count of unrated candidates added/made present after their last submission. */
  newPlayersToRate: z.number().int().nonnegative().optional(),
  /** Count only during the open window. Never exposes identities or individual scores. */
  ratingsReceivedCount: z.number().int().nonnegative().nullable().optional(),
  /**
   * Whether the server's viewer-safe projection contains somebody this viewer may rate.
   * Optional for old-server compatibility; clients treat absence as true so an older payload
   * cannot hide a valid prompt.
   */
  hasRatingCandidates: z.boolean().optional(),
  /** Additive post-match ballot capabilities; absence means an older server. */
  canVoteMvp: z.boolean().optional(),
  hasVotedMvp: z.boolean().optional(),
  mvpVotePlayerId: id.nullable().optional(),
  /**
   * What the record says you did — CV-78, and the owner's second amendment.
   *
   * **`hasCheckedIn` could never answer this.** Not checked in means `no_show` *or* never
   * recorded, so a finished match could only say "Played" or nothing, and the nothing covered
   * three unrelated states. `attendance` distinguishes them, so silence narrows to the one case
   * that is genuinely unknown.
   *
   * From `ATTENDANCE`, which `types.ts` already exports — this surfaces a fact the server holds
   * in `matchPlayers.attendance` rather than introducing one.
   */
  attendance: z.enum(ATTENDANCE),
  /**
   * **The ratings you have already given on this match — CV-85, owner's fourth amendment.**
   *
   * The rating screen could not show what you submitted, because nothing could ask: the contract
   * had a write schema and no read path. The owner reported it as a rating that vanished — it had
   * saved, and the screen had never been able to see it.
   *
   * **Stars, not the stored engine score.** The column is an integer and the scale is fractional,
   * so the server converts through `engineScoreToRatingStars` — safe because the mapping is
   * injective across all 41 admissible values, which CV-37's review measured.
   *
   * Keyed on `playerId` (the roster row), matching what `submitRating` answers with, so the
   * screen joins it to the list it already renders rather than to a second id space.
   */
  ratingsGiven: z.array(z.object({ playerId: id, stars: z.number() })),
});
export type MatchViewer = z.infer<typeof matchViewerSchema>;

/**
 * What this player may learn from ratings they received on one match.
 *
 * The three-rater gate is a privacy boundary, not merely an engine threshold: with one
 * rater the average identifies their score, and with two the names plus average tightly
 * constrain both scores. Pending and insufficient results therefore carry no identities
 * or aggregate at all.
 */
export const receivedRatingResultSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("pending") }),
  z.object({ status: z.literal("not_enough") }),
  z.object({
    status: z.literal("revealed"),
    averageStars: z.number().min(1).max(5),
    adjustment: ratingAdjustmentSchema.optional(),
    raterNames: z.array(z.string()).min(MIN_RATERS_TO_APPLY),
  }),
]);
export type ReceivedRatingResult = z.infer<typeof receivedRatingResultSchema>;

/**
 * Which squad a match belongs to, carried on the match itself.
 *
 * Just enough to label a card. The brief's Home is a **combined** feed across every squad
 * the viewer belongs to, and it requires that "every card identifies its squad, so a
 * combined feed is never ambiguous" — which is impossible if the match does not say. The
 * database has been ready for this since CB-27 made `matches.squad_id` non-null.
 *
 * A name and an id rather than the whole `Squad`: a card needs a label and a link target,
 * and `memberCount`/`isOwner`/`isArchived` are answers to questions nobody asks while
 * reading a list of matches. Whoever needs them here should have to decide to add them.
 */
export const squadRefSchema = z.object({
  /**
   * **The bundled crest this squad chose, or `null` for its initials — 2026-08-26.**
   *
   * A `SQUAD_CREST` id, never a URL: each app resolves it to its own bundled artwork. Unknown ids
   * fall back to initials rather than breaking a screen, so an app that has not shipped a new
   * crest yet degrades quietly instead of rendering nothing.
   */
  crest: squadCrestSchema.nullable().default(null),
  id,
  name: z.string(),
  /**
   * **The zone this squad kickoffs are read in.** Added deliberately, against the paragraph
   * above, which asks that anything joining this shape be argued for.
   *
   * The argument: every consumer of a match renders its kickoff, and a kickoff cannot be
   * rendered truthfully without knowing which wall clock it belongs to. This is not an answer
   * to a question nobody asks -- it is the one field here without which the label above it is
   * potentially a lie. The alternative was a second lookup from every surface that already
   * holds the match.
   */
  timezone: z.string(),
});
export type SquadRef = z.infer<typeof squadRefSchema>;

export const mvpWinnerSchema = z.object({
  playerId: id,
  userId: id.nullable(),
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
});
export type MvpWinner = z.infer<typeof mvpWinnerSchema>;

export const mvpContestResultSchema = z.object({
  squad: squadRefSchema.nullable(),
  outcome: z.discriminatedUnion("status", [
    z.object({ status: z.literal("not_enough") }),
    z.object({
      status: z.literal("awarded"),
      winners: z.array(mvpWinnerSchema).min(1),
    }),
  ]),
});
export type MvpContestResult = z.infer<typeof mvpContestResultSchema>;

export const matchMvpResultSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("pending") }),
  z.object({
    status: z.literal("revealed"),
    contests: z.array(mvpContestResultSchema).min(1),
  }),
]);
export type MatchMvpResult = z.infer<typeof matchMvpResultSchema>;

export const squadResultRecordSchema = z.object({
  wins: z.number().int().nonnegative(),
  draws: z.number().int().nonnegative(),
  losses: z.number().int().nonnegative(),
  disputesRaised: z.number().int().nonnegative(),
  unreportedAsHome: z.number().int().nonnegative(),
});
export type SquadResultRecord = z.infer<typeof squadResultRecordSchema>;

export const squadHeadToHeadSchema = z.object({
  opponent: squadRefSchema,
  wins: z.number().int().nonnegative(),
  draws: z.number().int().nonnegative(),
  losses: z.number().int().nonnegative(),
  disputesRaisedBySubject: z.number().int().nonnegative(),
  disputesRaisedByOpponent: z.number().int().nonnegative(),
  unreportedBySubject: z.number().int().nonnegative(),
  unreportedByOpponent: z.number().int().nonnegative(),
});
export type SquadHeadToHead = z.infer<typeof squadHeadToHeadSchema>;

export const opponentResponseSchema = z.object({
  status: z.enum(["pending", "accepted", "declined"]),
  respondedAt: isoDateTime.nullable(),
});
export type OpponentResponse = z.infer<typeof opponentResponseSchema>;

/** Public side choice: names a squad without exposing membership or controller state. */
export const guestSquadChoiceSchema = z.object({ id, name: z.string() });
export type GuestSquadChoice = z.infer<typeof guestSquadChoiceSchema>;

export const venueChangeSchema = z.object({
  changedAt: isoDateTime,
  from: z.object({ id, name: z.string() }),
  to: z.object({ id, name: z.string() }),
  actorName: z.string(),
});
export type VenueChange = z.infer<typeof venueChangeSchema>;
export const updateMatchVenueInput = z.object({ venueId: id }).strict();
export type UpdateMatchVenueInput = z.infer<typeof updateMatchVenueInput>;

export const matchSummarySchema = z.object({
  ratingsRevealAt: isoDateTime.nullable().optional(),
  latestVenueChange: venueChangeSchema.nullable().optional(),
  ratingsRevealedAt: isoDateTime.nullable().optional(),
  notPlayedAt: isoDateTime.nullable().optional(),
  attendanceUnrecorded: z.boolean().optional(),
  /** Public poster content fingerprint; absent on older servers, null before a result card exists. */
  resultCardVersion: z.string().nullable().optional(),
  /** Revealed public podium fingerprint; absent on older servers, null until reveal. */
  podiumCardVersion: z.string().nullable().optional(),
  /** Older servers omit this; squad match presentation deliberately ignores it. */
  title: z.preprocess((value) => value === undefined ? null : value, z.string().nullable().optional()),
  /** Display label only, never a squad identity or a records-eligible opponent. */
  opponentName: z.string().nullable().optional(),
  /** Absent on older servers and ordinary matches; accepted squad matches expose unreported state. */
  result: z.preprocess(
    (value) => value === undefined ? null : value,
    matchResultSchema.nullable().optional(),
  ),
  resultTeamColours: teamColoursSchema.nullable().optional(),
  squadMatchSettings: z.preprocess(value => value === undefined ? null : value, z.object({
    homeMinPlayers: z.number().int().min(2).max(30),
    awayMinPlayers: z.number().int().min(2).max(30).nullable(),
    homeConfirmed: z.number().int().nonnegative(),
    awayConfirmed: z.number().int().nonnegative(),
    homeSharesLineup: z.boolean(),
    awaySharesLineup: z.boolean(),
    revision: z.number().int().nonnegative(),
  }).nullable().optional()),
  invitationState: z.preprocess(value => value === undefined ? null : value, z.object({
    isOpen: z.boolean(),
    closesAt: isoDateTime,
    confirmation: z.enum(["pending", "accepted", "declined", "unconfirmed"]),
  }).nullable().optional()),
  id,
  slug: z.string(),
  status: z.enum(MATCH_STATUS),
  squad: squadRefSchema,
  /** Both default to null when an older server sends an ordinary-match payload. */
  awaySquad: z.preprocess(
    (value) => value === undefined ? null : value,
    squadRefSchema.nullable().optional(),
  ),
  opponentResponse: z.preprocess(
    (value) => value === undefined ? null : value,
    opponentResponseSchema.nullable().optional(),
  ),
  /** Additive organiser-seat state. Older servers and ordinary matches read as absent. */
  organizerId: z.preprocess(
    (value) => value === undefined ? null : value,
    id.nullable().optional(),
  ),
  homeSquadResponse: z.preprocess(
    (value) => value === undefined ? null : value,
    opponentResponseSchema.nullable().optional(),
  ),
  hostId: id,
  venue: venueSchema,
  kickoffAt: isoDateTime,
  durationMin: z.number().int().positive(),
  /** Actual final whistle. Missing from older servers means the scheduled end applies. */
  endedAt: z.preprocess(
    (value) => value === undefined ? null : value,
    isoDateTime.nullable().optional(),
  ),
  endedBy: z.object({ userId: id.nullable(), displayName: z.string(), automatic: z.boolean() }).nullable().optional(),
  fullTimeUndoUntil: isoDateTime.nullable().optional(),
  minPlayers: z.number().int().positive(),
  maxPlayers: z.number().int().positive().nullable(),
  lockedAt: isoDateTime.nullable(),
  teamMode: z.enum(TEAM_MODE),
  notes: z.string().nullable(),
  counts: matchCountsSchema,
  viewer: matchViewerSchema,
});
export type MatchSummary = z.infer<typeof matchSummarySchema>;

export const organizerTrailEntrySchema = z.object({
  kind: z.enum([
    "squad_accepted",
    "squad_declined",
    "result_reported",
    "result_corrected",
    "result_disputed",
    "kickoff_changed",
    "venue_changed",
  ]),
  occurredAt: isoDateTime,
  /** Present only for the organiser or the selected contact already visible for that squad. */
  actorName: z.string().min(1).nullable(),
  /** Present for a squad action even when its actor is not the selected visible contact. */
  squadName: z.string().min(1).nullable(),
});
export type OrganizerTrailEntry = z.infer<typeof organizerTrailEntrySchema>;

export const matchDetailSchema = matchSummarySchema.extend({
  venueHistory: z.array(venueChangeSchema).optional(),
  /** Server-redacted day scores, only after actual reveal; older servers omit this. */
  dayRanking: z.array(z.object({
    matchPlayerId: id, userId: id.nullable(), displayName: z.string(),
    rank: z.number().int().positive().nullable(), score: z.number().min(2).max(10).nullable(),
    hidden: z.boolean(), isViewer: z.boolean(),
    /** Match engine score versus saved before-rating (current overall on legacy rows). */
    formDirection: z.enum(['up', 'down']).nullable().optional(),
  })).nullable().optional(),
  hiddenFromHistoryAt: isoDateTime.nullable().optional(),
  /** Display-only identity for a neutral organiser; absent on older servers and ordinary matches. */
  organizerName: z.preprocess(
    (value) => value === undefined ? null : value,
    z.string().min(1).nullable().optional(),
  ),
  /** Fixture-officer contacts; never projected to either squad or an ordinary viewer. */
  organizerSquadContacts: z.preprocess(
    (value) => value === undefined ? null : value,
    z.object({
      home: z.object({ displayName: z.string().min(1) }).nullable(),
      away: z.object({ displayName: z.string().min(1) }).nullable(),
    }).nullable().optional(),
  ),
  /** Fixture-officer readiness counts; individual check-ins remain private. */
  organizerCheckInCounts: z.preprocess(
    (value) => value === undefined ? null : value,
    z.object({
      home: z.number().int().nonnegative(),
      away: z.number().int().nonnegative(),
    }).nullable().optional(),
  ),
  /** Shared sheets for the neutral organiser; null per side means that squad kept its sheet private. */
  organizerTeamSheets: z.preprocess(
    (value) => value === undefined ? null : value,
    z.object({
      home: z.array(organizerTeamSheetPlayerSchema).nullable(),
      away: z.array(organizerTeamSheetPlayerSchema).nullable(),
    }).nullable().optional(),
  ),
  /** A deliberately bounded fixture trail, visible only to the neutral organiser. */
  organizerTrail: z.preprocess(
    (value) => value === undefined ? null : value,
    z.array(organizerTrailEntrySchema).nullable().optional(),
  ),
  headToHead: squadHeadToHeadSchema.nullable().optional(),
  players: z.array(matchPlayerSchema),
  roles: z.array(matchRoleSchema),
  /** Null when this viewer did not check in and therefore could not receive a rating. */
  ratingReceived: receivedRatingResultSchema.nullable(),
  recapRatings: z.array(z.object({
    playerId: id,
    dayRating: z.number().int().min(20).max(100),
  })).optional(),
  /** Hidden tallies before reveal; after reveal only awards or an insufficient outcome escape. */
  mvpResult: z.preprocess(
    (value) => value === undefined ? null : value,
    matchMvpResultSchema.nullable().optional(),
  ),
  lineup: z.object({
    preference: z.object({
      accountMode: z.enum(["both", "ours"]),
      overrideMode: z.enum(["both", "ours"]).nullable(),
      revision: z.number().int().nonnegative(),
    }).nullable().optional(),
    sideSources: z.object({
      home: z.enum(["generated", "manual"]).nullable(),
      away: z.enum(["generated", "manual"]).nullable(),
    }).nullable().optional(),
    view: squadLineupViewSchema.nullable().optional(),
    revision: z.number().int().nonnegative(),
    generatedAt: isoDateTime.nullable(),
    updatedAt: isoDateTime.nullable(),
    /** Controller-only extension; absent on older servers, null once closed/revealed. */
    controllerEditingClosesAt: isoDateTime.nullable().optional(),
    afterFullTimeEdit: z.object({ at: isoDateTime, displayName: z.string() }).nullable().optional(),
    /** Whether the current saved lineup came from the balancing engine rather than an edit. */
    generated: z.boolean(),
    /** True when the confirmed roster no longer matches the roster last saved. */
    isStale: z.boolean(),
    teamColours: teamColoursSchema,
  }),
  /** Present only on a check-in response; true means distance was recorded but not enforced. */
  checkInVerificationSkipped: z.boolean().optional(),
});
export type MatchDetail = z.infer<typeof matchDetailSchema>;

/**
 * Public, unauthenticated view for /m/[slug]. Deliberately narrower than MatchDetail:
 * display names and badges only, no user ids, no viewer block.
 */
export const publicMatchSchema = z.object({
  ratingsOpenUntil: isoDateTime.nullable().optional(),
  /** Older payloads carry confirmed RSVPs; played rows have attendance evidence. */
  rosterKind: z.preprocess(value => value === undefined ? "confirmed" : value,
    z.enum(["confirmed", "played"]).optional()),
  /** Outsiders receive only an undisputed final result, never a pending or disputed claim. */
  result: z.preprocess(
    (value) => value === undefined ? null : value,
    publicMatchResultSchema.nullable().optional(),
  ),
  slug: z.string(),
  status: z.enum(MATCH_STATUS),
  venueName: z.string(),
  venueArea: z.string(),
  kickoffAt: isoDateTime,
  /**
   * **The squad zone, carried even though no squad is exposed here.**
   *
   * This page is opened cold, from a shared link, by someone who may be anywhere -- it is the
   * one surface in the product whose reader is least likely to share the squad wall clock.
   * Rendering it in the reader zone, or in a single hardcoded one, is how a stranger arrives
   * at the wrong hour. The zone is not squad identity and leaks nothing the venue does not.
   */
  timezone: z.string(),
  minPlayers: z.number().int().positive(),
  counts: matchCountsSchema,
  /** Empty for ordinary/legacy payloads; one pending side or two accepted sides. */
  guestSquadChoices: z.preprocess(
    (value) => value === undefined ? [] : value,
    z.array(guestSquadChoiceSchema).optional(),
  ),
  players: z.array(
    z.object({
      displayName: z.string(),
      /**
       * Null for every guest, and not by a policy branch: a photo can only come from a
       * `users` row, and a guest has none. `isVerified` is host *approval* of a tap-in,
       * not membership — an approved guest is still accountless — so keying the photo off
       * the account is what actually carries the owner's "members only" decision.
       */
      avatarUrl: z.string().nullable(),
      badge: z.enum(RELIABILITY_BADGE),
      isVerified: z.boolean(),
      jerseyNo: z.number().int().nullable().default(null),
      preferredPosition: z.enum(POSITION).nullable().default(null),
      /** Visible only when this reader may see the member's full identity. */
      snapHandle: z.string().nullable().default(null),
      socialPlatform: socialPlatformSchema,
    }),
  ),
  roles: z.array(
    z.object({
      kind: z.enum(ROLE_KIND),
      isRequired: z.boolean(),
      claimedByName: z.string().nullable(),
    }),
  ),
});
export type PublicMatch = z.infer<typeof publicMatchSchema>;

/* ------------------------------------------------------------------ *
 * Squads
 * ------------------------------------------------------------------ */

/**
 * A squad as its own member sees it.
 *
 * `memberCount` and no roster: the selector and the search result need a size, and neither
 * needs people. Whoever adds a roster here should have to decide to.
 */
export const squadSchema = z.object({
  resultRecord: squadResultRecordSchema.nullable().optional(),
  /**
   * **The bundled crest this squad chose, or `null` for its initials — 2026-08-26.**
   *
   * A `SQUAD_CREST` id, never a URL: each app resolves it to its own bundled artwork. Unknown ids
   * fall back to initials rather than breaking a screen, so an app that has not shipped a new
   * crest yet degrades quietly instead of rendering nothing.
   */
  crest: squadCrestSchema.nullable().default(null),
  id,
  name: z.string(),
  handle: z.string(),
  memberCount: z.number().int().nonnegative(),
  isArchived: z.boolean(),
  /**
   * Whether *this viewer* may rename or archive the squad.
   *
   * The brief makes the creator the owner for maintenance actions, and explicitly **not** an
   * approval role — everyone still joins and leaves freely. Without this the client has no
   * way to decide whether to draw those controls, and the only two options left are both
   * ones this board has rejected: draw them for everyone and let the server refuse, or hide
   * them from everyone and ship a maintenance action nobody can reach.
   *
   * Viewer-relative rather than an `ownerId` to compare against. Comparing ids client-side
   * is a rule reimplemented per surface, which is how `canApproveGuest` drifted from
   * `decideGuestApproval` in CV-30. This is the server's answer, carried.
   */
  isOwner: z.boolean(),
  viewerRole: z.enum(SQUAD_ROLE),
  /** The squad's discovery and admission rule. */
  visibility: z.enum(SQUAD_VISIBILITY),
  /** The zone this squad kickoffs are read in. See squadRefSchema. */
  timezone: z.string(),
});
export type Squad = z.infer<typeof squadSchema>;

/** A private roster row for squad maintenance. */
export const squadMemberSchema = z.object({
  player: playerSummarySchema,
  role: z.enum(SQUAD_ROLE),
});
export type SquadMember = z.infer<typeof squadMemberSchema>;

export const updateSquadMemberRoleInput = z.object({
  role: z.enum(["manager", "member"]),
});
export type UpdateSquadMemberRoleInput = z.infer<typeof updateSquadMemberRoleInput>;

/**
 * What a stranger searching sees, and **deliberately narrower than `Squad`**.
 *
 * `SQUADS_BRIEF.md`: "Search results should show only safe discovery data: name/handle and
 * member count, not match lists or member profiles." Search reaches **every squad in the
 * system**, so this is the same category of decision as `publicMatchSchema` — widening it
 * publishes something about a group to people outside it.
 *
 * **The route requires a session; this said "unauthenticated" and that was wrong.** Corrected
 * because it is the same defect the leave transaction had one file away — a comment claiming
 * a property the code does not have — and this one fails in the dangerous direction: a reader
 * trusting it could drop `requireUserId` from the search route believing the shape was
 * designed for anonymous callers.
 *
 * **Auth does not make the narrow shape unnecessary**, which is the point worth keeping. The
 * threat is not anonymity, it is *distance*: a signed-in member of one squad is still a
 * stranger to every other squad in the system, and search hands them a row about each one.
 *
 * It is a separate schema rather than a subset of `Squad` so that adding a field to the
 * member view cannot silently add it to the stranger view. That is exactly how
 * `publicMatchSchema` was nearly widened by accident in CB-12.
 */
export const squadSearchResultSchema = z.object({
  /**
   * **The bundled crest this squad chose, or `null` for its initials — 2026-08-26.**
   *
   * A `SQUAD_CREST` id, never a URL: each app resolves it to its own bundled artwork. Unknown ids
   * fall back to initials rather than breaking a screen, so an app that has not shipped a new
   * crest yet degrades quietly instead of rendering nothing.
   */
  crest: squadCrestSchema.nullable().default(null),
  id,
  name: z.string(),
  handle: z.string(),
  memberCount: z.number().int().nonnegative(),
});
export type SquadSearchResult = z.infer<typeof squadSearchResultSchema>;

/** Why this squad appears before the host types an opponent search. */
export const squadOpponentSuggestionSchema = squadSearchResultSchema.extend({
  reason: z.enum(["recent", "frequent", "discover"]),
});
export type SquadOpponentSuggestion = z.infer<typeof squadOpponentSuggestionSchema>;

/** Why an off-app opponent name looks like a public squad already on the app. */
export const offAppOpponentMatchSchema = squadSearchResultSchema.extend({
  reason: z.enum(["name", "handle", "close"]),
});
export type OffAppOpponentMatch = z.infer<typeof offAppOpponentMatchSchema>;

/**
 * An invitation waiting on an answer — CV-77.
 *
 * **Invitations are accepted, not applied.** The owner's call: squad membership is a visibility
 * grant, so being added without agreeing would put somebody's name on a roster and their squad's
 * matches in your app. Joining a squad you found is your choice; being put in one is also your
 * choice.
 *
 * Carries the squad you are being asked into and who asked, because both are the question. It
 * does **not** carry the invitee — every route returning these is scoped to the signed-in
 * viewer, and who else was invited is not the recipient's business.
 */
export const squadInvitationSchema = z.object({
  id,
  squad: squadSearchResultSchema,
  invitedByName: z.string(),
  createdAt: isoDateTime,
});
export type SquadInvitation = z.infer<typeof squadInvitationSchema>;

/** A pending invitation visible to members of the squad that sent it. */
export const squadPendingInvitationSchema = z.object({
  id,
  invitee: z.object({
    id,
    displayName: z.string(),
    avatarUrl: z.string().nullable(),
  }),
  createdAt: isoDateTime,
});
export type SquadPendingInvitation = z.infer<typeof squadPendingInvitationSchema>;

/** Accepting joins the squad; declining records the answer so nobody is asked on a loop. */
export const respondToInvitationInput = z.object({
  accept: z.boolean(),
});
export type RespondToInvitationInput = z.infer<typeof respondToInvitationInput>;

export const createSquadInput = z.object({
  name: z.string().trim().min(2).max(40),
  /**
   * **Optional, because choosing a crest must never stand between somebody and a squad.** The
   * picker is an offer during creation; skipping it produces a squad on initials that can pick one
   * later from Manage. Absent and `null` mean the same thing here.
   */
  crest: squadCrestSchema.nullable().optional(),
  /**
   * **Optional, and read from the creator device rather than asked for.**
   *
   * The person creating a squad is, in practice, where the squad plays -- so
   * Intl.DateTimeFormat().resolvedOptions().timeZone answers this correctly without a picker
   * nobody wants to fill in. Optional because an older client that does not send it must still
   * be able to create a squad; the server resolves the absence to the default zone.
   *
   * Not trusted. resolveSquadTimeZone validates it server-side, because this arrives from a
   * client like any other input.
   */
  timezone: z.string().trim().min(1).max(64).optional(),
});
export type CreateSquadInput = z.infer<typeof createSquadInput>;

/** Rename changes display data only. The stable search/join handle is never rewritten. */
/**
 * The owner-only identity update: the name, and now the crest.
 *
 * **One route rather than a third**, because a crest is identity in the same sense a name is —
 * chosen once, shown everywhere, and the owner's to decide. Visibility earned its own route by
 * being owner-*or-manager*; this has the same permission as renaming, so splitting it would have
 * meant two routes with one rule between them.
 *
 * `crest` is optional so that sending only a name still means "rename", not "rename and remove the
 * crest" — a client that predates crests must not silently strip one.
 */
export const renameSquadInput = z.object({
  name: z.string().trim().min(2).max(40),
  crest: squadCrestSchema.nullable().optional(),
});
export type RenameSquadInput = z.infer<typeof renameSquadInput>;

/** Owner/manager update of whether a squad is discoverable and open-join. */
export const updateSquadVisibilityInput = z.object({
  visibility: z.enum(SQUAD_VISIBILITY),
});
export type UpdateSquadVisibilityInput = z.infer<typeof updateSquadVisibilityInput>;

/* ------------------------------------------------------------------ *
 * Public-safety moderation
 * ------------------------------------------------------------------ */

export const MODERATION_REPORT_TARGET = ["user", "squad", "match", "venue"] as const;
export const MODERATION_REPORT_CATEGORY = [
  "abusive_content",
  "harassment",
  "impersonation",
  "spam",
  "other",
] as const;
export const MODERATION_REPORT_STATUS = ["open", "reviewing", "resolved", "dismissed"] as const;

export const createModerationReportInput = z.object({
  targetType: z.enum(MODERATION_REPORT_TARGET),
  targetId: id,
  category: z.enum(MODERATION_REPORT_CATEGORY),
  details: z.string().trim().min(1).max(500).nullable().optional(),
});
export type CreateModerationReportInput = z.infer<typeof createModerationReportInput>;

export const moderationReportSchema = z.object({
  id,
  reporterId: id,
  targetType: z.enum(["user", "squad"]),
  targetId: id,
  targetLabel: z.string().min(1).max(120),
  category: z.enum(MODERATION_REPORT_CATEGORY),
  details: z.string().nullable(),
  status: z.enum(MODERATION_REPORT_STATUS),
  reviewedBy: id.nullable(),
  reviewedAt: isoDateTime.nullable(),
  resolutionNote: z.string().nullable(),
  createdAt: isoDateTime,
  updatedAt: isoDateTime,
});
/** Build-19 additive response; the Build-18 schema above must keep its closed enum. */
export const moderationReportV19Schema = moderationReportSchema.extend({
  targetType: z.enum(MODERATION_REPORT_TARGET),
});
export type ModerationReport = z.infer<typeof moderationReportV19Schema>;

export const updateModerationReportInput = z.object({
  status: z.enum(MODERATION_REPORT_STATUS),
  resolutionNote: z.string().trim().min(1).max(500).nullable().optional(),
});
export type UpdateModerationReportInput = z.infer<typeof updateModerationReportInput>;

export const userBlockSchema = z.object({
  blockedUserId: id,
  /** Current display name, so block management never depends on discovery visibility. */
  displayName: z.string(),
  createdAt: isoDateTime,
});
export type UserBlock = z.infer<typeof userBlockSchema>;

export const moderationEnforcementInput = z.object({
  suspended: z.boolean(),
  reason: z.string().trim().min(1).max(500).nullable().optional(),
});
export type ModerationEnforcementInput = z.infer<typeof moderationEnforcementInput>;

/* ------------------------------------------------------------------ *
 * Product feedback
 * ------------------------------------------------------------------ */

export const FEEDBACK_PLATFORM = ["ios", "android", "web"] as const;

export const submitFeedbackInput = z.object({
  text: z.string().trim().min(1).max(2_000),
  appVersion: z.string().trim().min(1).max(64),
  platform: z.enum(FEEDBACK_PLATFORM),
});
export type SubmitFeedbackInput = z.infer<typeof submitFeedbackInput>;

export const feedbackReceiptSchema = z.object({
  id,
  createdAt: isoDateTime,
});
export type FeedbackReceipt = z.infer<typeof feedbackReceiptSchema>;

/**
 * What happened to the leaver's hosted matches, returned so the client can say so
 * immediately.
 *
 * **This exists because there is no notification path yet.** The owner's rule is that a
 * transfer or a cancellation caused by someone leaving must never be silent — and CB-14 is
 * unbuilt, so until it lands the only way anyone learns is the screen in front of the person
 * who caused it. Returning the outcome is what makes that possible; a bare success would
 * make the honest version impossible to write.
 */
export const leaveSquadOutcomeSchema = z.object({
  transferred: z.array(
    z.object({ matchId: id, slug: z.string(), newHostName: z.string() }),
  ),
  cancelled: z.array(z.object({ matchId: id, slug: z.string(), reason: z.string() })),
});
export type LeaveSquadOutcome = z.infer<typeof leaveSquadOutcomeSchema>;

/**
 * Per-fixture instruction supplied while deleting an organiser account.
 *
 * Omission is deliberate: it means "do nothing", so the server returns the fixture to the
 * first squad that accepted it (or cancels it when neither did). A handover names a squad,
 * not an arbitrary user; the server selects an account-backed owner/manager and keeps the
 * ordinary two-seat authority model intact.
 */
export const organizerFixtureDeletionResolutionSchema = z.discriminatedUnion("action", [
  z.object({ matchId: id, action: z.literal("handover"), squadId: id }),
  z.object({ matchId: id, action: z.literal("cancel") }),
]);
export type OrganizerFixtureDeletionResolution = z.infer<
  typeof organizerFixtureDeletionResolutionSchema
>;

export const deleteAccountInputSchema = z.object({
  organizerFixtures: z.array(organizerFixtureDeletionResolutionSchema).max(100).default([]),
});
export type DeleteAccountInput = z.infer<typeof deleteAccountInputSchema>;

/**
 * What deleting your account did to other people's matches — CV-57.
 *
 * **The same argument as `leaveSquadOutcomeSchema` above**: a deletion can transfer somebody
 * else's ball or call one off, and the person who caused it is entitled to see which. A bare
 * acknowledgement would make the confirmation screen impossible to write honestly.
 *
 * **Deliberately narrower than the server's own outcome, and the difference is the point.**
 * `apps/web/src/server/account/delete.ts` also carries `newHostId` and `notifyUserIds` — the
 * latter being the user ids of everybody confirmed on a cancelled match. The screen needs
 * neither, and handing that list back across the wire from an *account-deletion* endpoint runs
 * against the grain of the feature, even though the caller could already read those rosters.
 * The wide shape stays server-side; this is what crosses.
 *
 * Added under the owner's one-time amendment of this frozen file, taken after CV-57 merged so
 * the shape could no longer move — see the board entry recording that decision.
 */
export const deleteAccountOutcomeSchema = z.object({
  transferred: z.array(
    z.object({ matchId: id, slug: z.string(), venueName: z.string(), newHostName: z.string() }),
  ),
  cancelled: z.array(
    z.object({ matchId: id, slug: z.string(), venueName: z.string(), reason: z.string() }),
  ),
});
export type DeleteAccountOutcome = z.infer<typeof deleteAccountOutcomeSchema>;

/** One overlapping booking, with only the identity the viewer may already know. */
export const pitchClashSchema = z.object({
  relation: z.enum(["own", "other"]),
  /** Null means an otherwise private fixture; the overlap fact itself is still useful. */
  title: z.string().min(1).nullable(),
});
export type PitchClash = z.infer<typeof pitchClashSchema>;

export const pitchClashInput = z.object({
  venueId: id,
  kickoffAt: isoDateTime,
  durationMin: z.number().int().positive(),
  /** Editing a fixture must not report the fixture as its own clash. */
  excludeMatchId: id.optional(),
});
export type PitchClashInput = z.infer<typeof pitchClashInput>;

/* ------------------------------------------------------------------ *
 * Requests
 * ------------------------------------------------------------------ */

/**
 * **No control or invisible formatting characters in names people type, except the ones emoji need**
 * (owner, 2026-10-14: a title with an emoji copied from the internet was refused). Emoji sequences
 * such as runner and flag variants are glued with a zero-width joiner (U+200D) and tag characters
 * (U+E0020 to U+E007F); ZWNJ (U+200C) is ordinary text in Persian and other scripts. Direction
 * overrides and other format characters stay refused, because they can disguise what a name says.
 */
export const VISIBLE_TEXT = /^(?:(?![\p{Cc}\p{Cf}])[\s\S]|[\u200C\u200D]|[\u{E0020}-\u{E007F}])+$/u;

export const createMatchInput = z.object({
  title: z.string().trim().min(1).max(60).regex(VISIBLE_TEXT, "Title cannot contain control characters").nullable().optional(),
  opponentName: z.string().trim().min(2).max(60).regex(VISIBLE_TEXT, "Opponent name cannot contain control characters").nullable().optional(),
  /**
   * The squad this ball belongs to. A caller may omit it only while the viewer belongs to
   * exactly one active squad; the server refuses to guess once there is a real choice.
   * Keeping that narrow fallback lets today's single-squad create screens continue working
   * until the design-owned selector lands.
   */
  squadId: id.optional(),
  venueId: id,
  kickoffAt: isoDateTime,
  durationMin: z.number().int().positive().default(90),
  minPlayers: z.number().int().min(2).max(30),
  maxPlayers: z.number().int().min(2).max(40).nullable().default(null),
  /** Owner, 2026-09-29: auto-balance by default, and no role is required unless chosen. */
  teamMode: z.enum(TEAM_MODE).default("auto"),
  requiredRoles: z.array(z.enum(ROLE_KIND)).default([]),
  notes: z.string().max(500).nullable().default(null),
});
export type CreateMatchInput = z.infer<typeof createMatchInput>;

export const updateMatchDetailsInput = z.object({
  title: z.string().trim().min(1).max(60).regex(VISIBLE_TEXT, "Title cannot contain control characters").nullable(),
  notes: z.string().max(500).nullable(),
});
export type UpdateMatchDetailsInput = z.infer<typeof updateMatchDetailsInput>;

/** Dedicated route input: an older server rejects the route instead of stripping the opponent. */
export const createSquadMatchInput = createMatchInput.omit({ squadId: true, minPlayers: true, opponentName: true }).extend({
  /** Omitted only for a neutral organiser; each squad supplies its threshold when accepting. */
  homeMinPlayers: z.number().int().min(2).max(30).optional(),
  shareLineupWithOpponent: z.boolean().optional(),
  homeSquadId: id,
  awaySquadId: id,
  asOrganizer: z.boolean().optional(),
  opponentName: z.never().optional(),
}).superRefine((value, context) => {
  if (value.asOrganizer !== true && value.homeMinPlayers === undefined) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["homeMinPlayers"],
      message: "Choose how many the home squad needs",
    });
  }
});
export type CreateSquadMatchInput = z.infer<typeof createSquadMatchInput>;
/** Optional only for pending legacy rows; settings-mode service requires explicit away consent. */
export const acceptSquadMatchInput = z.object({
  /** Required when one controller represents both sides of an organiser fixture. */
  actingSquadId: id.optional(),
  /** Organiser fixtures use the same side-neutral field for either squad. */
  minPlayers: z.number().int().min(2).max(30).optional(),
  awayMinPlayers: z.number().int().min(2).max(30).optional(),
  shareLineupWithOpponent: z.boolean().optional(),
});
export type AcceptSquadMatchInput = z.infer<typeof acceptSquadMatchInput>;

export const offerOrganizerInput = z.object({ organizerId: id });
export type OfferOrganizerInput = z.infer<typeof offerOrganizerInput>;

export const declineSquadMatchInput = z.object({ actingSquadId: id.optional() });
export type DeclineSquadMatchInput = z.infer<typeof declineSquadMatchInput>;

/** A declined or unanswered callout becomes an ordinary ball with an explicit team mode. */
export const convertSquadMatchInput = z.object({
  teamMode: z.enum(TEAM_MODE),
});
export type ConvertSquadMatchInput = z.infer<typeof convertSquadMatchInput>;

/** Identifies which side withdrew when one person controls both squads. */
export const cancelMatchInput = z.object({
  actingSquadId: id.optional(),
});
export type CancelMatchInput = z.infer<typeof cancelMatchInput>;

/** `waitlist` is server-assigned only — a client may not request it. */
export const rsvpInput = z.object({
  rsvp: z.enum(["in", "conditional", "out"]),
  arrangedArrivalAt: isoDateTime.nullable().optional(),
  squadId: id.optional(),
});
export type RsvpInput = z.infer<typeof rsvpInput>;

export const remindSquadInput = z.object({ squadId: id.optional() });
export type RemindSquadInput = z.infer<typeof remindSquadInput>;

export const pingSquadMemberInput = z.object({
  squadId: id,
  userId: id,
});
export type PingSquadMemberInput = z.infer<typeof pingSquadMemberInput>;

export const squadReminderResultSchema = z.object({ nextAvailableAt: isoDateTime });
export type SquadReminderResult = z.infer<typeof squadReminderResultSchema>;

/** Drops the current host out and passes ownership atomically. Null auto-picks. */
export const transferHostInput = z.object({
  nomineeId: id.nullable().default(null),
});
export type TransferHostInput = z.infer<typeof transferHostInput>;

export const generateLineupInput = z.object({
  /** Generation may replace a stale proposal, but never a newer host edit. */
  expectedRevision: z.number().int().nonnegative(),
});
export type GenerateLineupInput = z.infer<typeof generateLineupInput>;

export const lineupAssignmentSchema = z.object({
  playerId: id,
  team: z.enum(TEAM),
  slot: lineupSlotSchema,
});
export type LineupAssignment = z.infer<typeof lineupAssignmentSchema>;

export const saveLineupInput = z.object({
  /** Prevents two host devices from silently overwriting each other. */
  expectedRevision: z.number().int().nonnegative(),
  assignments: z.array(lineupAssignmentSchema),
  teamColours: teamColoursSchema.optional(),
}).superRefine((input, context) => {
  const players = new Set<string>();
  const slots = new Set<string>();
  for (const assignment of input.assignments) {
    if (players.has(assignment.playerId)) {
      context.addIssue({ code: "custom", message: "A player may appear only once" });
    }
    players.add(assignment.playerId);
    const slot = `${assignment.team}:${assignment.slot.position}:${assignment.slot.ordinal}`;
    if (slots.has(slot)) {
      context.addIssue({ code: "custom", message: "A lineup slot may be used only once" });
    }
    slots.add(slot);
  }
});
export type SaveLineupInput = z.infer<typeof saveLineupInput>;

export const sideLineupContextInput = z.object({
  sideSquadId: id,
  expectedRevision: z.number().int().nonnegative(),
  expectedSettingsRevision: z.number().int().nonnegative(),
});
export const generateSideLineupInput = sideLineupContextInput;
export type GenerateSideLineupInput = z.infer<typeof generateSideLineupInput>;
export const saveSideLineupInput = sideLineupContextInput.extend({
  assignments: z.array(lineupAssignmentSchema),
});
export type SaveSideLineupInput = z.infer<typeof saveSideLineupInput>;
export const updateSideSharingInput = z.object({
  sideSquadId: id,
  expectedSettingsRevision: z.number().int().nonnegative(),
  shareLineupWithOpponent: z.boolean(),
});
export type UpdateSideSharingInput = z.infer<typeof updateSideSharingInput>;
export const updateAccountLineupViewInput = z.object({
  mode: z.enum(["both", "ours"]),
  expectedPreferenceRevision: z.number().int().nonnegative(),
});
export type UpdateAccountLineupViewInput = z.infer<typeof updateAccountLineupViewInput>;
export const updateMatchLineupViewInput = z.object({
  sideSquadId: id,
  mode: z.enum(["both", "ours"]).nullable(),
  expectedPreferenceRevision: z.number().int().nonnegative(),
});
export type UpdateMatchLineupViewInput = z.infer<typeof updateMatchLineupViewInput>;

export const createCompetitionInput = z.object({
  name: z.string().trim().min(2).max(60),
  format: competitionFormatSchema,
  squadIds: z.array(id),
}).superRefine((input, context) => {
  if (new Set(input.squadIds).size !== input.squadIds.length) {
    context.addIssue({ code: "custom", message: "Competition squads must be unique", path: ["squadIds"] });
  }
  const [minimum, maximum] = input.format === "league" ? [3, 12] : [4, 16];
  if (input.squadIds.length < minimum || input.squadIds.length > maximum) {
    context.addIssue({ code: "custom", message: `${input.format} competitions need ${minimum}-${maximum} squads`, path: ["squadIds"] });
  }
});
export type CreateCompetitionInput = z.infer<typeof createCompetitionInput>;

export const respondCompetitionEntryInput = z.object({ accept: z.boolean() });
export type RespondCompetitionEntryInput = z.infer<typeof respondCompetitionEntryInput>;
export const scheduleCompetitionRoundInput = z.object({
  round: z.number().int().positive(),
  fixtures: z.array(z.object({ kickoffAt: isoDateTime, venueId: id })),
});
export type ScheduleCompetitionRoundInput = z.infer<typeof scheduleCompetitionRoundInput>;
export const competitionTiebreakInput = z.object({ winnerSquadId: id });
export type CompetitionTiebreakInput = z.infer<typeof competitionTiebreakInput>;

const resultReportCoreInput = z.object({
  expectedRevision: z.number().int().nonnegative(),
});
export const reportMatchResultInput = z.discriminatedUnion("kind", [
  resultReportCoreInput.extend({
    kind: z.literal("outcome"),
    outcome: z.enum(MATCH_RESULT_OUTCOME),
  }),
  resultReportCoreInput.extend({
    kind: z.literal("score"),
    homeScore: z.number().int().min(0).max(99),
    awayScore: z.number().int().min(0).max(99),
  }),
  resultReportCoreInput.extend({
    kind: z.literal("forfeit"),
    forfeitedSide: z.enum(["home", "away", "both"]),
  }),
]);
export type ReportMatchResultInput = z.infer<typeof reportMatchResultInput>;

export const reviseMatchResultInput = z.object({
  expectedRevision: z.number().int().nonnegative(),
  /** Required only when one controller can represent both squads. */
  actingSquadId: id.optional(),
});
export type ReviseMatchResultInput = z.infer<typeof reviseMatchResultInput>;

export const claimRoleInput = z.object({
  kind: z.enum(ROLE_KIND),
});
export type ClaimRoleInput = z.infer<typeof claimRoleInput>;

export const checkInInput = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracyM: z.number().positive().nullable().default(null),
});
export type CheckInInput = z.infer<typeof checkInInput>;

/**
 * **Saying you are on your way, and roughly when — #273, owner's contract pass of 2026-10-18.**
 *
 * **No location, deliberately.** Check-in is geofenced because it is the claim that decides
 * whether a match counted; this is a courtesy to the people waiting, and asking for a position
 * fix from somebody walking to the pitch would be both unreliable and a privacy cost for a
 * sentence on a screen.
 *
 * The three ETAs are a closed set rather than a free number, matching the three buttons the
 * player is actually offered and the `match_players_on_my_way_complete` check in the database.
 * A minute count typed by hand would have to be validated into the same three values anyway, and
 * an arbitrary "47 minutes" is not an answer the squad can use.
 */
export const onMyWayInput = z.object({
  etaMinutes: z.union([z.literal(5), z.literal(10), z.literal(20)]),
});
export type OnMyWayInput = z.infer<typeof onMyWayInput>;

/** Public endpoint — no auth. Creates a shadow profile pending host approval. */
export const guestTapInInput = z.object({
  name: z.string().trim().min(2).max(40),
  snapHandle: z.string().trim().min(2).max(40).optional(),
  jerseyNo: z.number().int().min(1).max(99).optional(),
  preferredPosition: z.enum(POSITION).optional(),
  squadId: id.optional(),
});
export type GuestTapInInput = z.infer<typeof guestTapInInput>;

export const addPlayerInput = z.object({
  userId: id.optional(),
  name: z.preprocess(
    (value) => typeof value === "string" && value.trim() === "" ? undefined : value,
    z.string().trim().min(2).max(40).optional(),
  ),
  jerseyNo: z.number().int().min(1).max(99).optional(),
  preferredPosition: z.enum(POSITION).optional(),
  squadId: id.optional(),
}).refine((input) => input.userId !== undefined || input.name !== undefined || input.jerseyNo !== undefined, {
  message: "Enter a name or jersey number",
  path: ["name"],
});
export type AddPlayerInput = z.infer<typeof addPlayerInput>;

/**
 * The natural input a player gives, deliberately separate from the internal 50–99 skill
 * score. One decimal place keeps the control quick while still allowing a considered 4.3.
 */
export const ratePlayerInput = z.object({
  /**
   * **Increments of 0.05, owner-authorised 2026-08-25.** The rate screen offers a typed value on
   * football's ten-point scale beside the stars, and the two must land on the same number —
   * ten-scale halves to stars, so `8.7` is `4.35★`, which tenths reject.
   *
   * Widening only admits values; every rating already stored is a multiple of 0.1 and therefore
   * still valid. `ratings.overall` was widened from `integer` in the same pass to hold them.
   */
  stars: z.number().min(1).max(5).multipleOf(0.05),
});
export type RatePlayerInput = z.infer<typeof ratePlayerInput>;

/** Echoes the rating the signed-in player just stored without exposing the engine score. */
export const ratingSubmissionSchema = z.object({
  matchId: id,
  playerId: id,
  stars: ratePlayerInput.shape.stars,
});
export type RatingSubmission = z.infer<typeof ratingSubmissionSchema>;

export const mvpVoteInputSchema = z.object({ candidatePlayerId: id });
export type MvpVoteInput = z.infer<typeof mvpVoteInputSchema>;

export const mvpVoteSubmissionSchema = z.object({
  matchId: id,
  candidatePlayerId: id,
});
export type MvpVoteSubmission = z.infer<typeof mvpVoteSubmissionSchema>;

export const mvpVoteClearSchema = z.object({ cleared: z.literal(true) });
export type MvpVoteClear = z.infer<typeof mvpVoteClearSchema>;

/** Quorum is exported with the wire contract so copy/tests cannot silently choose another floor. */
export const MVP_BALLOT_QUORUM = MIN_MVP_BALLOTS;

/**
 * CB-31. **This schema is older than its route** — it was cited a few hundred lines below as
 * an example of a shape with nothing behind it, and the field it got wrong survived because
 * nothing ever validated against it.
 *
 * **Every field is optional and that is the semantic: absent means leave it alone.** A
 * settings screen that sends only what changed must not blank the rest, and `null` is a
 * distinct instruction — clear this — which is why `snapHandle` and `jerseyNo` are
 * `.nullable().optional()` while `displayName` is merely optional. There is no way to have
 * no display name.
 */
export const updateProfileInput = z.object({
  recruitingSeen: z.uuid().optional(),
  displayedBadge: achievementBadgeSchema.optional(),
  showDayRating: z.boolean().optional(),
  displayName: z.string().min(2).max(40).optional(),
  /** Empty in the UI is sent as null so the account name becomes the football-label fallback. */
  nickname: z.string().trim().min(1).max(24).nullable().optional(),
  /**
   * **A join key, not a display field** — `claimShadowProfiles` matches it against
   * `matchPlayers.guestSnap` to attach a guest's roster history to an account. Editable per
   * the owner's 2026-08-17 decision, and safe only because that function has no production
   * callers. See the standing constraint in `WORKPLAN.md`: it may never be triggered by
   * typed text, only by verified ownership of the handle.
   */
  snapHandle: z.string().min(2).max(40).nullable().optional(),
  socialPlatform: z.enum(SOCIAL_PLATFORM).optional(),
  /**
   * **Two, not four.** The owner decided a primary and a secondary on 2026-08-15; this said
   * `.max(4)` from the day it was written and no caller ever tested the difference. Order is
   * meaningful — index 0 is the primary — which is why this is an array rather than a set.
   */
  // Repeating one value cannot express a primary/secondary preference.
  positions: z.array(z.enum(POSITION)).max(2).refine(
    (positions) => new Set(positions).size === positions.length,
    { message: "Primary and secondary positions must be different" },
  ).optional(),
  jerseyNo: z.number().int().min(1).max(99).nullable().optional(),
  matchNotificationsEnabled: z.boolean().optional(),
  matchCallsNotificationsEnabled: z.boolean().optional(),
  checkInNotificationsEnabled: z.boolean().optional(),
  squadReachNotificationsEnabled: z.boolean().optional(),
  resultsNotificationsEnabled: z.boolean().optional(),
  squadAdminNotificationsEnabled: z.boolean().optional(),
  allowCrossSquadRatings: z.boolean().optional(),
  visibility: z.enum(PROFILE_VISIBILITY).optional(),
  /** A client may complete only the setup flow version it actually understands. */
  onboardingVersion: z.literal(CURRENT_ONBOARDING_VERSION).optional(),
  /** New clients may switch the server-owned product mode; legacy requests cannot. */
  appMode: appModeSchema.optional(),
});
export type UpdateProfileInput = z.infer<typeof updateProfileInput>;

export const registerPushTokenInput = z.object({
  token: z.string().min(1),
  platform: z.enum(["ios", "android"]),
});
export type RegisterPushTokenInput = z.infer<typeof registerPushTokenInput>;

/**
 * What the server recorded, echoed back.
 *
 * Registration could have returned nothing — it is an idempotent upsert and the client has
 * no decision to make with the answer. It returns the stored row instead so that the thing
 * a test asserts is an *outcome* rather than that a call was made, which is the distinction
 * CB-24 was briefed to hunt and the one CB-16 had to build a harness to recover.
 *
 * `lastSeenAt` is the field worth having back: it is the server's clock, and a device whose
 * registration silently stopped refreshing is the failure mode that makes push go quiet
 * without any error anywhere.
 */
export const pushTokenRegistrationSchema = z.object({
  token: z.string(),
  platform: z.enum(["ios", "android"]),
  lastSeenAt: z.string(),
});
export type PushTokenRegistration = z.infer<typeof pushTokenRegistrationSchema>;

/** Browser Push API subscription sent only after an explicit permission grant. */
export const webPushSubscriptionInputSchema = z.object({
  endpoint: z.string().min(1).max(2048),
  keys: z.object({
    p256dh: z.string().min(40).max(256),
    auth: z.string().min(16).max(128),
  }).strict(),
  expirationTime: z.number().int().nonnegative().nullable(),
  vapidKeyId: z.string().min(1).max(128),
}).strict();
export type WebPushSubscriptionInput = z.infer<typeof webPushSubscriptionInputSchema>;

/** Delete is session-bound; the browser identifies only its own opaque endpoint. */
export const deleteWebPushSubscriptionInputSchema = z.object({
  endpoint: z.string().min(1).max(2048),
}).strict();
export type DeleteWebPushSubscriptionInput = z.infer<typeof deleteWebPushSubscriptionInputSchema>;

/** No endpoint or encryption credential is echoed back from an account API. */
export const webPushSubscriptionRegistrationSchema = z.object({
  vapidKeyId: z.string(),
  expirationTime: z.string().nullable(),
  lastSeenAt: z.string(),
});
export type WebPushSubscriptionRegistration = z.infer<typeof webPushSubscriptionRegistrationSchema>;

export const deleteWebPushSubscriptionOutcomeSchema = z.object({ removed: z.boolean() });
export type DeleteWebPushSubscriptionOutcome = z.infer<typeof deleteWebPushSubscriptionOutcomeSchema>;

/** Public by design; the private VAPID key never crosses this contract. */
export const webPushPublicKeySchema = z.object({
  publicKey: z.string(),
  keyId: z.string(),
});
export type WebPushPublicKey = z.infer<typeof webPushPublicKeySchema>;

/* ------------------------------------------------------------------ *
 * Errors
 * ------------------------------------------------------------------ */

export const API_ERROR = [
  "unauthorized",
  "forbidden",
  "not_found",
  "validation_failed",
  "match_full",
  "match_cancelled",
  "rsvp_closed",
  "outside_checkin_window",
  "outside_checkin_radius",
  "checkin_location_inaccurate",
  "already_checked_in",
  "role_already_claimed",
  "rate_limited",
  /**
   * Squad rules, distinct from `forbidden` on purpose.
   *
   * `SQUADS_BRIEF.md` asks for stable codes for these specific refusals, because each has a
   * different thing for a screen to say. Collapsing them into `forbidden` would leave the
   * client guessing which of several situations it is in from a message string.
   *
   * **`not_a_squad_member` refuses a squad action, never a match read.** The owner's call,
   * 2026-08-16. It is a 403, which tells the viewer the squad exists and they are simply not
   * in it — honest, because squads are globally searchable and they may have arrived from a
   * search result. That argument does **not** carry to matches: the brief's invariant is that
   * a non-member cannot enumerate *or read* a squad's matches, and a 403 there would confirm
   * both that the id exists and which squad it belongs to. A non-member reading a match gets
   * `not_found`, which reveals nothing. Same refusal, two codes, because the two leak
   * differently.
   *
   * **There is deliberately no `squad_leave_blocked`.** It was drafted here and dropped by
   * the owner on 2026-08-16, because nothing can throw it: leaving is self-service and the
   * host case resolves by transfer-or-cancel rather than by refusal. A code with no rule
   * behind it is the shape this board has now found four times — `updateProfileInput`,
   * `registerPushToken`, the cancel route — and every one of them read as finished work
   * that no caller could reach.
   */
  "squad_not_found",
  "squad_archived",
  "not_a_squad_member",
  /** The saved revision or eligible roster changed; refresh before overwriting it. */
  "lineup_conflict",
  /**
   * The server failed in a way no domain rule describes — a missing environment
   * variable, an unreachable database, a bug.
   *
   * Added 2026-08-15 because its absence had a measured cost. Every unexpected
   * exception used to escape the route handler as Next's own 500 page, whose body no
   * client can parse, so both apps rendered "the match server returned an invalid
   * error" for every server-side fault. That message cannot distinguish a missing
   * config value from a dead database, and an afternoon went into a diagnosis the
   * server already knew.
   *
   * It is deliberately its own code rather than a reused domain one. `http.test.ts`
   * has always asserted that an unexpected exception must not be disguised as a
   * contract error, and that principle stands: this code claims nothing about the
   * request, it says only that the failure was ours.
   */
  "internal_error",
] as const;
/** Endpoint-only additions kept outside the build-18-frozen global error enum. */
export const SQUAD_VENUE_API_ERROR = ["name_rejected", "venue_nearby"] as const;
export type ApiErrorCode = (typeof API_ERROR)[number] | (typeof SQUAD_VENUE_API_ERROR)[number];

export const apiErrorSchema = z.object({
  error: z.enum(API_ERROR),
  message: z.string(),
  details: z.unknown().optional(),
});
export type ApiError = z.infer<typeof apiErrorSchema>;

export const squadVenueApiErrorSchema = z.object({
  error: z.enum(SQUAD_VENUE_API_ERROR),
  message: z.string(),
  details: z.unknown().optional(),
});

/* ------------------------------------------------------------------ *
 * Routes
 * ------------------------------------------------------------------ */

/** Private referral DTO: never included in public player summaries. */
export const referralSummarySchema = z.object({
  available: z.boolean(),
  code: z.string().nullable(),
  qualifiedCount: z.number().int().nonnegative(),
  canApply: z.boolean(),
  attributed: z.boolean(),
});
export type ReferralSummary = z.infer<typeof referralSummarySchema>;
// Shape validation only: even malformed code guesses consume the server rate limit.
export const applyReferralInputSchema = z.object({ code: z.string().max(100) });
export type ApplyReferralInput = z.infer<typeof applyReferralInputSchema>;

export const routes = {
  referral: "/api/me/referral",
  offAppMatches: "/api/matches/off-app",
  me: "/api/me",
  /**
   * Every registered profile, or one squad's members — CV-79.
   *
   * **A query parameter rather than a new route, on the owner's cheaper-path authorisation.**
   * The unfiltered form is not legacy: it is what the invite picker wants, where showing
   * everybody is the point. The filtered form is what the Squad tab wants now that a second
   * squad exists and "squad means every profile" has expired.
   */
  players: (squadId?: string) =>
    squadId ? `/api/players?squadId=${encodeURIComponent(squadId)}` : "/api/players",
  searchPlayers: (query: string) => `/api/players?q=${encodeURIComponent(query)}`,
  player: (playerId: string) => `/api/players/${playerId}`,
  venues: "/api/venues",
  competitions: "/api/competitions",
  competition: (competitionId: string) => `/api/competitions/${competitionId}`,
  respondCompetitionEntry: (competitionId: string, squadId: string) =>
    `/api/competitions/${competitionId}/entries/${squadId}`,
  scheduleCompetitionRound: (competitionId: string) => `/api/competitions/${competitionId}/rounds`,
  competitionTiebreak: (matchId: string) => `/api/competition-fixtures/${matchId}/tiebreak`,

  matches: "/api/matches",
  pitchClashes: "/api/matches/pitch-clashes",
  /** Dedicated creation keeps an older server from silently stripping the opponent. */
  squadMatches: "/api/matches/squad",
  match: (matchId: string) => `/api/matches/${matchId}`,
  reportMatchResult: (matchId: string) => `/api/matches/${matchId}/result`,
  endMatch: (matchId: string) => `/api/matches/${matchId}/full-time`,
  undoFullTime: (matchId: string) => `/api/matches/${matchId}/full-time/undo`,
  removeFromHistory: (matchId: string) => `/api/matches/${matchId}/remove-from-history`,
  notPlayed: (matchId: string) => `/api/matches/${matchId}/not-played`,
  disputeMatchResult: (matchId: string) => `/api/matches/${matchId}/result/dispute`,
  withdrawMatchResultDispute: (matchId: string) => `/api/matches/${matchId}/result/dispute/withdraw`,
  acceptSquadMatch: (matchId: string) => `/api/matches/${matchId}/opponent/accept`,
  declineSquadMatch: (matchId: string) => `/api/matches/${matchId}/opponent/decline`,
  convertSquadMatch: (matchId: string) => `/api/matches/${matchId}/opponent/convert`,
  offerOrganizer: (matchId: string) => `/api/matches/${matchId}/organizer/offer`,
  acceptOrganizerOffer: (matchId: string) => `/api/matches/${matchId}/organizer/accept`,
  stepDownOrganizer: (matchId: string) => `/api/matches/${matchId}/organizer/step-down`,
  publish: (matchId: string) => `/api/matches/${matchId}/publish`,
  cancel: (matchId: string) => `/api/matches/${matchId}/cancel`,
  rsvp: (matchId: string) => `/api/matches/${matchId}/rsvp`,
  remindSquad: (matchId: string) => `/api/matches/${matchId}/remind-squad`,
  pingSquadMember: (matchId: string) => `/api/matches/${matchId}/ping-player`,
  transferHost: (matchId: string) => `/api/matches/${matchId}/host/transfer`,
  generateLineup: (matchId: string) => `/api/matches/${matchId}/lineup/generate`,
  lineup: (matchId: string) => `/api/matches/${matchId}/lineup`,
  generateSideLineup: (matchId: string) => `/api/matches/${matchId}/lineup/side/generate`,
  sideLineup: (matchId: string) => `/api/matches/${matchId}/lineup/side`,
  sideSharing: (matchId: string) => `/api/matches/${matchId}/lineup/sharing`,
  matchLineupView: (matchId: string) => `/api/matches/${matchId}/lineup/view`,
  accountLineupView: "/api/me/lineup-view",
  claimRole: (matchId: string) => `/api/matches/${matchId}/roles/claim`,
  releaseRole: (matchId: string) => `/api/matches/${matchId}/roles/release`,
  checkIn: (matchId: string) => `/api/matches/${matchId}/checkin`,
  /**
   * #273. Beside `checkIn` because it answers the same question from the other side of the
   * walk — "are you coming" rather than "are you here" — and the nudge that asks offers both.
   */
  onMyWay: (matchId: string) => `/api/matches/${matchId}/on-my-way`,
  addPlayer: (matchId: string) => `/api/matches/${matchId}/players`,
  /**
   * CB-33. `DELETE` on the same collection `addPlayer` posts to, because it is the same
   * resource — a roster row — and inventing a `/remove` verb path would say otherwise.
   *
   * **Scoped to `host_added` rows by the server, not by the caller.** A route that could
   * delete any roster row is a far larger authority than the one approved: it would let a
   * host silently remove a member who had answered, leaving them to discover it by finding
   * themselves missing.
   */
  removePlayer: (matchId: string, playerId: string) =>
    `/api/matches/${matchId}/players/${playerId}`,
  approveGuest: (matchId: string, playerId: string) =>
    `/api/matches/${matchId}/guests/${playerId}/approve`,
  rejectGuest: (matchId: string, playerId: string) =>
    `/api/matches/${matchId}/guests/${playerId}`,
  /**
   * CV-35. **The route has existed and been tested since before anything could call it** —
   * `vouchAttendance`, `decideVouch` and an entry in the frozen `REPORT_KIND` vocabulary all
   * live, with no contract entry, no client method and no screen.
   *
   * It matters more than the other dead routes this board has found. `adjudicateNoShows`
   * marks people as no-shows **automatically**, and vouching is the only way to correct a
   * wrong one — so the product could damage somebody's show rate, which is the number the
   * whole assurance model rests on, and offer them no way to contest it.
   */
  vouch: (matchId: string, playerId: string) =>
    `/api/matches/${matchId}/players/${playerId}/vouch`,
  ratePlayer: (matchId: string, playerId: string) =>
    `/api/matches/${matchId}/players/${playerId}/rating`,
  mvpVote: (matchId: string) => `/api/matches/${matchId}/mvp-vote`,

  /**
   * CB-32. The authenticated match, addressed by the slug a shared link carries.
   *
   * **A shared link only has a slug**: `publicMatchSchema` deliberately omits `id`, because
   * the poster is served to strangers and should not hand out internal identifiers. So a
   * member following a link into the app had no way to reach the real screen, and
   * `m/[slug].tsx` resolved it by scanning `listMatches` for a matching slug.
   *
   * That works only while every match is visible to everybody. The squads brief requires the
   * opposite — a non-member cannot enumerate a squad's matches — so the scan degrades into
   * "not found" for exactly the person a link was shared with. A direct lookup asks the
   * server the question instead of filtering an answer to a different one.
   */
  matchBySlug: (slug: string) => `/api/matches/by-slug/${slug}`,
  publicMatch: (slug: string) => `/api/public/matches/${slug}`,
  guestTapIn: (slug: string) => `/api/public/matches/${slug}/tap-in`,
  ogCard: (slug: string) => `/api/og/match/${slug}`,
  podiumCard: (slug: string) => `/api/og/match/${slug}/podium`,

  registerPushToken: "/api/push/register",
  webPushPublicKey: "/api/push/web/key",
  webPushSubscriptions: "/api/push/web/subscriptions",

  /* ---- Public-safety moderation (Gate 2) ---- */

  moderationReports: "/api/moderation/reports",
  moderationReport: (reportId: string) => `/api/moderation/reports/${reportId}`,
  userBlocks: "/api/blocks",
  userBlock: (userId: string) => `/api/blocks/${userId}`,
  moderateUser: (userId: string) => `/api/moderation/users/${userId}`,
  moderateSquad: (squadId: string) => `/api/moderation/squads/${squadId}`,

  feedback: "/api/feedback",

  /* ---- Squads (CB-28) ---- */

  /** `GET` lists the squads you belong to; `POST` creates one and joins you to it. */
  squads: "/api/squads",
  /**
   * Global discovery of public squads. Private squads never reach this response. The response is
   * `squadSearchResultSchema`, which is deliberately narrower than `Squad` — a stranger sees
   * a name, a handle and a size, never a roster.
   */
  searchSquads: (query: string) => `/api/squads/search?q=${encodeURIComponent(query)}`,
  squadOpponents: (homeSquadId: string, query: string) =>
    `/api/squads/${homeSquadId}/opponents?q=${encodeURIComponent(query)}`,
  squadOpponentSuggestions: (homeSquadId: string, opponentName?: string) =>
    `/api/squads/${homeSquadId}/opponents/suggestions${opponentName === undefined
      ? ""
      : `?name=${encodeURIComponent(opponentName)}`}`,
  /**
   * CV-135, owner-authorized 2026-08-25. The `n` most popular public squads, so orientation
   * can offer them before someone creates a duplicate not knowing the real one exists. Same
   * response shape as `searchSquads` — `squadSearchResultSchema` — and the same reason.
   */
  popularSquads: "/api/squads/popular",
  /** `PATCH` renames; `DELETE` performs the one-way V1 archive. */
  squad: (squadId: string) => `/api/squads/${squadId}`,
  squadVenues: (squadId: string) => `/api/squads/${squadId}/venues`,
  squadVenue: (squadId: string, venueId: string) => `/api/squads/${squadId}/venues/${venueId}`,
  /** Owner/manager visibility update, separated from owner-only rename. */
  squadVisibility: (squadId: string) => `/api/squads/${squadId}/visibility`,
  joinSquad: (squadId: string) => `/api/squads/${squadId}/join`,
  leaveSquad: (squadId: string) => `/api/squads/${squadId}/leave`,
  /**
   * CV-77. `GET` lists the invitations waiting on **you**; `POST` on a squad invites somebody
   * into it. Scoped to the viewer on both sides — the list never names other invitees.
   */
  myInvitations: "/api/invitations",
  inviteToSquad: (squadId: string) => `/api/squads/${squadId}/invitations`,
  squadMembers: (squadId: string) => `/api/squads/${squadId}/members`,
  squadMember: (squadId: string, userId: string) => `/api/squads/${squadId}/members/${userId}`,
  respondToInvitation: (invitationId: string) => `/api/invitations/${invitationId}`,
} as const;
