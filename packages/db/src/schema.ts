/**
 * Database schema.
 *
 * FROZEN FILE unless the owner explicitly authorizes a schema pass. Gate 2 moderation
 * tables and migration 0010 were authorized on 2026-08-22; the four additive squad-vs-squad
 * columns were authorized for isolated feature work on 2026-09-11. Unrelated schema work
 * remains frozen; item-10 settings/provenance/account columns are authorized on the
 * feature line by the owner dispatch at origin/main 29828c7, disposable PGlite only.
 * A workaround here is how the schema quietly forks between two agents.
 *
 * Conventions:
 * - All ids are UUIDs, including Better Auth's. Better Auth is configured with
 *   `advanced.database.generateId = crypto.randomUUID` so its tables match ours and
 *   the API contract's `z.uuid()` holds everywhere.
 * - All timestamps are `timestamptz`. Kickoff times are displayed in TIMEZONE from shared/config; storing
 *   offset-aware costs nothing and removes a whole category of bug.
 * - Status/enum-ish columns are `text` narrowed with `$type<...>()` rather than pgEnum:
 *   adding a value to a Postgres enum is a migration ordeal, adding one to a union is not.
 */

import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type {
  Attendance,
  MatchStatus,
  MatchResultOutcome,
  PlayerSource,
  Position,
  ProfileVisibility,
  ReportKind,
  RoleKind,
  SquadRole,
  SquadVisibility,
  Rsvp,
  Team,
  TeamColour,
  TeamMode,
} from "@campus-ball/shared";

const createdAt = timestamp("created_at", { withTimezone: true })
  .notNull()
  .defaultNow();
const updatedAt = timestamp("updated_at", { withTimezone: true })
  .notNull()
  .defaultNow();

/* ------------------------------------------------------------------ *
 * Better Auth core tables
 * ------------------------------------------------------------------ */

export const users = pgTable("users", {
  id: uuid("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt,
  updatedAt,
});

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt,
    updatedAt,
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
    }),
    scope: text("scope"),
    password: text("password"),
    createdAt,
    updatedAt,
  },
  (t) => [
    uniqueIndex("accounts_provider_account_idx").on(t.providerId, t.accountId),
  ],
);

export const verifications = pgTable("verifications", {
  id: uuid("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt,
  updatedAt,
});

/* ------------------------------------------------------------------ *
 * Players
 * ------------------------------------------------------------------ */

/** Shared builders let migration tooling include additive columns before runtime reads do. */
export const profileColumns = () => ({
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  displayName: text("display_name").notNull(),
  /** Optional short football name used on formations and other match-facing labels. */
  nickname: text("nickname"),
  snapHandle: text("snap_handle"),
  /** Null preserves the pre-Build-20 meaning: every existing handle is Snapchat. */
  socialPlatform: text("social_platform").$type<"snapchat" | "instagram" | "x" | "other">(),
  positions: jsonb("positions").$type<Position[]>().notNull().default([]),
  jerseyNo: integer("jersey_no"),
  /** One owner-facing switch for every match notification. New accounts opt in by default. */
  matchNotificationsEnabled: boolean("match_notifications_enabled").notNull().default(true),
  matchCallsNotificationsEnabled: boolean("match_calls_notifications_enabled").notNull().default(true),
  checkInNotificationsEnabled: boolean("check_in_notifications_enabled").notNull().default(true),
  squadReachNotificationsEnabled: boolean("squad_reach_notifications_enabled").notNull().default(true),
  resultsNotificationsEnabled: boolean("results_notifications_enabled").notNull().default(true),
  squadAdminNotificationsEnabled: boolean("squad_admin_notifications_enabled").notNull().default(true),
  /** Global, private opt-in before an opposing match side may submit a peer rating. */
  allowCrossSquadRatings: boolean("allow_cross_squad_ratings").notNull().default(false),
  /** Zero until the account completes or deliberately skips the current setup flow. */
  onboardingVersion: integer("onboarding_version").notNull().default(0),
  /** Private item-10 default; never add it to a public player projection. */
  lineupViewMode: text("lineup_view_mode").$type<"both" | "ours">().notNull().default("both"),
  lineupViewRevision: integer("lineup_view_revision").notNull().default(0),
  /** Server-owned product mode. */
  appMode: text("app_mode").$type<"playing" | "organizing">().notNull().default("playing"),
  /** First explicit answer to the build-20 role choice; null means this account has not been asked. */
  appModeChosenAt: timestamp("app_mode_chosen_at", { withTimezone: true }),

  /**
   * Who may see this person beyond the squads they share — `VISIBILITY_BRIEF.md`, stage 2.
   *
   * **Defaulted, never backfilled**, exactly as `squads.timezone` was: every account that
   * existed before this column already behaved as `public`, so the default *is* the truthful
   * historical value rather than a guess standing in for one.
   *
   * The rule this column feeds is the most restrictive one that applies to a surface — a
   * `private` person keeps their full name off the public match page for anyone who is not a
   * squadmate, while squadmates are unaffected. The reveal rules for ratings are stricter still
   * and are not governed by this.
   */
  visibility: text("visibility").$type<ProfileVisibility>().notNull().default("public"),

  /**
   * When this player's founding badge was revealed to them — CV-111. Null until it happens.
   *
   * **Storage is what makes the ninth amendment's field mean anything.** `ogBadgeRevealedAt` is
   * a server timestamp precisely so the reveal survives a reinstall and a second device; that
   * promise needs a column, not a client store. Set once, on the first check-in a founding member
   * completes, and never moved after.
   */
  ogBadgeRevealedAt: timestamp("og_badge_revealed_at", { withTimezone: true }),

  /**
   * Stored as a float on purpose. Rounding to an integer would let a sub-0.5 delta
   * round to zero every match and freeze a player's rating permanently. Rounding is
   * a display concern only — see displayRating() in @campus-ball/shared/rating.
   */
  rating: doublePrecision("rating").notNull().default(80),
  /** Completed matches attended. Drives the provisional flag; maintained by attendance. */
  matchesPlayed: integer("matches_played").notNull().default(0),

  /**
   * Set when a web guest later signs up and claims their shadow profile, inheriting
   * that shadow's history.
   */
  claimedShadowAt: timestamp("claimed_shadow_at", { withTimezone: true }),
  /** A suspended account may authenticate only far enough to receive a stable refusal. */
  suspendedAt: timestamp("suspended_at", { withTimezone: true }),
  suspensionReason: text("suspension_reason"),
  createdAt,
  updatedAt,
});

export const profiles = pgTable("profiles", profileColumns(), (t) => [
  check("profiles_lineup_view_mode_valid", sql`${t.lineupViewMode} in ('both', 'ours')`),
  check("profiles_lineup_view_revision_valid", sql`${t.lineupViewRevision} >= 0`),
  check("profiles_social_platform_valid", sql`${t.socialPlatform} is null or ${t.socialPlatform} in ('snapchat', 'instagram', 'x', 'other')`),
]);

/* ------------------------------------------------------------------ *
 * Squads
 * ------------------------------------------------------------------ */

/**
 * An independent group of people who play together.
 *
 * A squad is a **discovery and visibility boundary, not a second copy of a player**.
 * Ratings, reliability, positions and history stay global to the person across every squad
 * they belong to — `SQUADS_BRIEF.md` makes that an invariant, and it is the one that keeps
 * this from becoming per-squad identities.
 */
export const squads = pgTable("squads", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  /**
   * The public join target, unique and case-insensitively normalised from the name.
   *
   * Separate from `name` because the display name may be changed later while the thing
   * people search for and join must stay unambiguous. Uniqueness lives here, not on `name`.
   */
  normalizedHandle: text("normalized_handle").notNull().unique(),
  /**
   * **Which bundled crest this squad chose — 2026-08-26, owner-authorised.**
   *
   * A `SQUAD_CREST` id such as `"shield-stripes"`, never a URL: each app resolves the id to its
   * own bundled artwork, so the row does not depend on a hosting arrangement that could move.
   *
   * **Nullable, and staying that way.** Every squad that existed before this column keeps its
   * initials, and choosing a crest is an offer during creation rather than a step somebody must
   * complete to make a squad. Not validated at the database layer — the contract owns the set,
   * and a stored id the apps no longer ship falls back to initials rather than breaking a screen.
   */
  crest: text("crest"),
  /**
   * The two colours the crest is painted in — `CREST_COLOUR` ids, not hexes.
   *
   * **Ids for the same reason the crest itself is one:** a stored hex would freeze today's palette
   * into every existing row, so correcting a colour that turned out to read badly would mean a
   * data migration rather than changing one constant. Null whenever `crest` is null; the three
   * always travel together and the contract carries them as a single object.
   */
  crestPrimary: text("crest_primary"),
  crestSecondary: text("crest_secondary"),
  /**
   * The IANA zone every one of this squad kickoffs is read in -- not the readers zone.
   *
   * A pickup match happens at a place and a time, and the people organising it think in that
   * places wall clock. Formatting in the readers zone would show a travelling player a kickoff
   * nobody else in the squad sees.
   *
   * Defaulted rather than backfilled: every squad that existed before this column played in
   * America/Detroit, so the default IS the historical truth and no data migration is owed.
   *
   * Validated on write by resolveSquadTimeZone. An unusable string here throws inside
   * Intl.DateTimeFormat on every surface that renders a kickoff.
   */
  timezone: text("timezone").notNull().default("America/Detroit"),
  /** Public squads are discoverable and open-join; private squads are invitation-only. */
  visibility: text("visibility").$type<SquadVisibility>().notNull().default("public"),
  /** The most recent actor to change visibility. Null until the first change. */
  visibilityChangedBy: uuid("visibility_changed_by").references(() => users.id),
  /** The time of the most recent visibility change. Null until the first change. */
  visibilityChangedAt: timestamp("visibility_changed_at", { withTimezone: true }),
  createdBy: uuid("created_by")
    .notNull()
    .references(() => users.id),
  createdAt,
  /** Archiving stops new joins and new matches while retaining history. */
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  /** Operator moderation is reversible and independent from owner-driven archival. */
  suspendedAt: timestamp("suspended_at", { withTimezone: true }),
  suspensionReason: text("suspension_reason"),
});

/* ------------------------------------------------------------------ *
 * Venues
 * ------------------------------------------------------------------ */

export const venues = pgTable("venues", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  area: text("area").notNull(),
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
  checkinRadiusM: integer("checkin_radius_m").notNull().default(250),
  /**
   * Curated venues are recommended only to squads in the same IANA timezone.
   * Null deliberately remains global for legacy or genuinely region-neutral recommendations.
   * Squad-owned pitches ignore this field and remain visible to their own members.
   */
  timezone: text("timezone"),
  notes: text("notes"),
  /** Null means a curated Recommended venue. */
  squadId: uuid("squad_id").references(() => squads.id, { onDelete: "set null" }),
  /** Preserves who supplied a squad pitch while allowing account deletion. */
  addedBy: uuid("added_by").references(() => users.id, { onDelete: "set null" }),
  pitchCount: integer("pitch_count"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt,
}, (t) => [
  index("venues_squad_idx").on(t.squadId),
  check("venues_pitch_count_valid", sql`${t.pitchCount} is null or ${t.pitchCount} between 1 and 12`),
]);

/**
 * Membership. Public squads are open-join; private squads admit through accepted invitations.
 *
 * Cascades on both sides: deleting a squad should not leave memberships behind, and the
 * account-deletion decision in `QUESTIONS.md` §5b anonymises a user in place rather than
 * deleting the row, so the user cascade is for genuine hard deletes only.
 */
export const squadMembers = pgTable(
  "squad_members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    squadId: uuid("squad_id")
      .notNull()
      .references(() => squads.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").$type<SquadRole>().notNull().default("member"),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Joining is idempotent by construction rather than by a check in the service.
    uniqueIndex("squad_members_squad_user_idx").on(t.squadId, t.userId),
    index("squad_members_user_idx").on(t.userId),
  ],
);

/**
 * A squad invitation, pending until the invitee answers — CV-77.
 *
 * **A separate table rather than a status column on `squad_members`, and the reason is the
 * failure mode.** A pending membership living in `squad_members` would make every existing
 * reader wrong by omission: `listMySquads`, `visibleToViewer`, host-candidate selection and the
 * leave transaction all read that table, and a missed filter in the third would let somebody who
 * never accepted inherit a match. Silent, and the class this board has caught six times. A
 * forgotten join here shows nothing instead, which is visible and harmless.
 *
 * **Membership stays the single source of truth for "is in the squad".** Accepting writes a
 * `squad_members` row through the same path `joinSquad` uses; this table never grants
 * visibility on its own.
 *
 * `respondedAt` and `status` rather than deleting the row on an answer: a declined invitation is
 * why somebody is not in a squad, and deleting it would let the same person be invited
 * repeatedly with no record that they said no.
 */
export const squadInvitations = pgTable(
  "squad_invitations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    squadId: uuid("squad_id")
      .notNull()
      .references(() => squads.id, { onDelete: "cascade" }),
    inviteeId: uuid("invitee_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /**
     * No `onDelete`, deliberately, matching `matchPlayers.invitedBy`: an invitation records who
     * asked, and a deleted inviter must not erase that. CV-57 anonymises rather than deletes, so
     * the row survives and reads as a tombstone like everything else they touched.
     */
    invitedBy: uuid("invited_by").notNull().references(() => users.id),
    status: text("status").notNull().default("pending"),
    createdAt,
    respondedAt: timestamp("responded_at", { withTimezone: true }),
  },
  (t) => [
    /**
     * One live invitation per person per squad. Inviting somebody twice is idempotent by
     * construction rather than by a check somebody has to remember — the same argument
     * `squad_members_squad_user_idx` makes one table up.
     */
    uniqueIndex("squad_invitations_squad_invitee_idx").on(t.squadId, t.inviteeId),
    index("squad_invitations_invitee_idx").on(t.inviteeId),
  ],
);

/* ------------------------------------------------------------------ *
 * Competitions
 * ------------------------------------------------------------------ */

export const competitions = pgTable(
  "competitions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizerUserId: uuid("organizer_user_id")
      .notNull()
      .references(() => users.id),
    name: text("name").notNull(),
    format: text("format").$type<"league" | "knockout">().notNull(),
    status: text("status").$type<"inviting" | "active" | "finished" | "cancelled">()
      .notNull()
      .default("inviting"),
    createdAt,
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  },
  (t) => [
    index("competitions_organizer_idx").on(t.organizerUserId),
    check("competitions_name_length", sql`char_length(btrim(${t.name})) between 2 and 60`),
    check("competitions_format_valid", sql`${t.format} in ('league', 'knockout')`),
    check("competitions_status_valid", sql`${t.status} in ('inviting', 'active', 'finished', 'cancelled')`),
    check("competitions_terminal_state", sql`
      (${t.status} = 'finished' and ${t.finishedAt} is not null and ${t.cancelledAt} is null) or
      (${t.status} = 'cancelled' and ${t.cancelledAt} is not null and ${t.finishedAt} is null) or
      (${t.status} in ('inviting', 'active') and ${t.finishedAt} is null and ${t.cancelledAt} is null)
    `),
  ],
);

export const competitionEntries = pgTable(
  "competition_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    competitionId: uuid("competition_id")
      .notNull()
      .references(() => competitions.id, { onDelete: "cascade" }),
    squadId: uuid("squad_id")
      .notNull()
      .references(() => squads.id),
    seed: integer("seed").notNull(),
    invitedAt: timestamp("invited_at", { withTimezone: true }).notNull().defaultNow(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    declinedAt: timestamp("declined_at", { withTimezone: true }),
    respondedBy: uuid("responded_by").references(() => users.id),
  },
  (t) => [
    uniqueIndex("competition_entries_competition_squad_idx").on(t.competitionId, t.squadId),
    uniqueIndex("competition_entries_competition_seed_idx").on(t.competitionId, t.seed),
    index("competition_entries_squad_idx").on(t.squadId),
    check("competition_entries_seed_valid", sql`${t.seed} > 0`),
    check("competition_entries_response_exclusive", sql`${t.acceptedAt} is null or ${t.declinedAt} is null`),
    check("competition_entries_response_actor_complete", sql`
      (${t.acceptedAt} is null and ${t.declinedAt} is null and ${t.respondedBy} is null) or
      ((${t.acceptedAt} is not null or ${t.declinedAt} is not null) and ${t.respondedBy} is not null)
    `),
  ],
);

export const matches = pgTable(
  "matches",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Public share slug used in /m/[slug]. Short and unguessable. */
    slug: text("slug").notNull().unique(),
    /**
     * The squad this match belongs to. Exactly one, always.
     *
     * `notNull` here is the end state; migration `0001` reaches it in three steps —
     * add nullable, backfill every existing row onto the canonical legacy squad, then set
     * the constraint. A single `ADD COLUMN ... NOT NULL` fails on the first existing row,
     * and this database has real ones.
     *
     * No `onDelete`: a squad with matches must not be deletable out from under them.
     * Archiving is the supported end of a squad's life.
     */
    squadId: uuid("squad_id")
      .notNull()
      .references(() => squads.id),
    /** Invited opponent. Null preserves every ordinary, single-squad match. */
    awaySquadId: uuid("away_squad_id").references(() => squads.id),
    /** Off-app display label; nullable and never an away squad identity. */
    opponentName: text("opponent_name"),
    /** Optional public heading for an ordinary match; squad matchups keep structural names. */
    title: text("title"),
    /** Neutral fixture owner. When set, the host is not inferred to control either squad. */
    organizerUserId: uuid("organizer_user_id").references(() => users.id),
    /** Competition provenance. Null preserves every standalone fixture. */
    competitionId: uuid("competition_id").references(() => competitions.id),
    /** One-based round number within a competition. */
    competitionRound: integer("competition_round"),
    organizerOfferUserId: uuid("organizer_offer_user_id").references(() => users.id),
    /** Organiser fixtures require an explicit answer from both squads. */
    homeSquadAcceptedAt: timestamp("home_squad_accepted_at", { withTimezone: true }),
    homeSquadDeclinedAt: timestamp("home_squad_declined_at", { withTimezone: true }),
    /** Mutually exclusive invitation decisions; null/null is pending. */
    awaySquadAcceptedAt: timestamp("away_squad_accepted_at", { withTimezone: true }),
    awaySquadDeclinedAt: timestamp("away_squad_declined_at", { withTimezone: true }),
    /** Null pairs preserve the existing combined-threshold/shared-lineup rule. */
    homeMinPlayers: integer("home_min_players"),
    awayMinPlayers: integer("away_min_players"),
    homeSharesLineup: boolean("home_shares_lineup"),
    awaySharesLineup: boolean("away_shares_lineup"),
    squadSettingsRevision: integer("squad_settings_revision").notNull().default(0),
    /** Manual ownership on one side must not freeze the other side's automatic proposal. */
    homeLineupSource: text("home_lineup_source").$type<"generated" | "manual">(),
    awayLineupSource: text("away_lineup_source").$type<"generated" | "manual">(),
    /** CV-187: nullable, revisioned squad-match result; zero/null preserves every old row. */
    resultOutcome: text("result_outcome").$type<MatchResultOutcome>(),
    resultHomeScore: integer("result_home_score"),
    resultAwayScore: integer("result_away_score"),
    /** A walkover reason; `both` has no winner and is not a draw. */
    resultForfeitedSide: text("result_forfeited_side").$type<"home" | "away" | "both">(),
    resultReportedAt: timestamp("result_reported_at", { withTimezone: true }),
    /** Actor who filed the current result; nullable only for pre-column legacy reports. */
    resultReportedBy: uuid("result_reported_by").references(() => users.id),
    resultChallengeClosesAt: timestamp("result_challenge_closes_at", { withTimezone: true }),
    resultDisputedAt: timestamp("result_disputed_at", { withTimezone: true }),
    /** The squad that owns the active dispute; a timestamp alone cannot authorize withdrawal. */
    resultDisputedBySquadId: uuid("result_disputed_by_squad_id").references(() => squads.id),
    resultRevision: integer("result_revision").notNull().default(0),
    /** Knockout advancement for a counted draw; never changes the reported match result. */
    tiebreakWinnerSquadId: uuid("tiebreak_winner_squad_id").references(() => squads.id),
    hostId: uuid("host_id")
      .notNull()
      .references(() => users.id),
    venueId: uuid("venue_id")
      .notNull()
      .references(() => venues.id),

    kickoffAt: timestamp("kickoff_at", { withTimezone: true }).notNull(),
    durationMin: integer("duration_min").notNull().default(90),
    /** Actual final whistle. Null preserves the scheduled end for every existing match. */
    endedAt: timestamp("ended_at", { withTimezone: true }),

    /** The assurance-contract threshold. The match locks at this many confirmed. */
    minPlayers: integer("min_players").notNull(),
    maxPlayers: integer("max_players"),

    status: text("status").$type<MatchStatus>().notNull().default("draft"),
    teamMode: text("team_mode").$type<TeamMode>().notNull().default("none"),
    notes: text("notes"),

    lockedAt: timestamp("locked_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    /** Ratings stay hidden until this passes — the double-blind reveal. */
    ratingsRevealAt: timestamp("ratings_reveal_at", { withTimezone: true }),
    ratingsRevealedAt: timestamp("ratings_revealed_at", { withTimezone: true }),
    /** Optimistic-concurrency and staleness metadata for the saved lineup. */
    lineupRevision: integer("lineup_revision").notNull().default(0),
    lineupGeneratedAt: timestamp("lineup_generated_at", { withTimezone: true }),
    lineupUpdatedAt: timestamp("lineup_updated_at", { withTimezone: true }),
    /** Match-specific shirt colours, edited with the saved lineup. */
    teamAColour: text("team_a_colour").$type<TeamColour>().notNull().default("green"),
    teamBColour: text("team_b_colour").$type<TeamColour>().notNull().default("white"),
    createdAt,
    updatedAt,
  },
  (t) => [
    index("matches_kickoff_idx").on(t.kickoffAt),
    /** Pitch-clash lookup: equality on venue, then the proposed window's kickoff bound. */
    index("matches_venue_kickoff_idx").on(t.venueId, t.kickoffAt),
    check("matches_off_app_opponent", sql`${t.opponentName} is null or (${t.awaySquadId} is null and char_length(btrim(${t.opponentName})) between 2 and 60)`),
    index("matches_status_idx").on(t.status),
    // Every authenticated match read is scoped to a squad the viewer belongs to, so this is
    // the access path rather than a nice-to-have.
    index("matches_squad_idx").on(t.squadId),
    index("matches_away_squad_idx").on(t.awaySquadId),
    index("matches_competition_round_idx").on(t.competitionId, t.competitionRound),
    check("matches_competition_shape", sql`
      (${t.competitionId} is null and ${t.competitionRound} is null) or
      (${t.competitionId} is not null and ${t.competitionRound} > 0)
    `),
    check("matches_tiebreak_draw_only", sql`
      ${t.tiebreakWinnerSquadId} is null or
      (${t.competitionId} is not null and ${t.resultOutcome} = 'draw' and
       (${t.tiebreakWinnerSquadId} = ${t.squadId} or ${t.tiebreakWinnerSquadId} = ${t.awaySquadId}))
    `),
    check(
      "matches_home_squad_response_exclusive",
      sql`${t.homeSquadAcceptedAt} is null or ${t.homeSquadDeclinedAt} is null`,
    ),
    check(
      "matches_away_squad_response_exclusive",
      sql`${t.awaySquadAcceptedAt} is null or ${t.awaySquadDeclinedAt} is null`,
    ),
    check("matches_squad_settings_shape", sql`
      (${t.homeMinPlayers} is null and ${t.awayMinPlayers} is null and
       ${t.homeSharesLineup} is null and ${t.awaySharesLineup} is null and
       ${t.homeLineupSource} is null and ${t.awayLineupSource} is null) or
      (${t.awaySquadId} is not null and ${t.organizerUserId} is null and
       ${t.homeMinPlayers} is not null and ${t.homeMinPlayers} between 2 and 30 and
       ${t.homeSharesLineup} is not null and ${t.awaySharesLineup} is not null and
       ((${t.awaySquadAcceptedAt} is null and ${t.awayMinPlayers} is null) or
        (${t.awaySquadAcceptedAt} is not null and ${t.awayMinPlayers} is not null and
         ${t.awayMinPlayers} between 2 and 30))) or
      (${t.awaySquadId} is not null and ${t.organizerUserId} is not null and
       ((${t.homeSquadAcceptedAt} is null and ${t.homeMinPlayers} is null and ${t.homeSharesLineup} is null) or
        (${t.homeSquadAcceptedAt} is not null and ${t.homeMinPlayers} between 2 and 30 and ${t.homeSharesLineup} is not null)) and
       ((${t.awaySquadAcceptedAt} is null and ${t.awayMinPlayers} is null and ${t.awaySharesLineup} is null) or
        (${t.awaySquadAcceptedAt} is not null and ${t.awayMinPlayers} between 2 and 30 and ${t.awaySharesLineup} is not null)))
    `),
    check("matches_squad_settings_revision_valid", sql`${t.squadSettingsRevision} >= 0`),
    check("matches_home_lineup_source_valid", sql`${t.homeLineupSource} is null or ${t.homeLineupSource} in ('generated', 'manual')`),
    check("matches_away_lineup_source_valid", sql`${t.awayLineupSource} is null or ${t.awayLineupSource} in ('generated', 'manual')`),
    check("matches_result_revision_valid", sql`${t.resultRevision} >= 0`),
    check("matches_result_dispute_owner_complete", sql`
      (${t.resultDisputedAt} is null and ${t.resultDisputedBySquadId} is null) or
      (${t.resultDisputedAt} is not null and ${t.resultDisputedBySquadId} is not null and
       (${t.resultDisputedBySquadId} = ${t.squadId} or ${t.resultDisputedBySquadId} = ${t.awaySquadId}))
    `),
    check("matches_result_outcome_valid", sql`${t.resultOutcome} is null or ${t.resultOutcome} in ('home_win', 'draw', 'away_win')`),
    check("matches_result_forfeit_valid", sql`coalesce((
      (${t.resultForfeitedSide} is null and (${t.resultRevision} = 0 or ${t.resultOutcome} is not null)) or
      (${t.resultForfeitedSide} = 'home' and ${t.resultOutcome} = 'away_win' and ${t.resultHomeScore} is null and ${t.resultAwayScore} is null) or
      (${t.resultForfeitedSide} = 'away' and ${t.resultOutcome} = 'home_win' and ${t.resultHomeScore} is null and ${t.resultAwayScore} is null) or
      (${t.resultForfeitedSide} = 'both' and ${t.resultOutcome} is null and ${t.resultHomeScore} is null and ${t.resultAwayScore} is null)
    ), false)`),
    check("matches_result_core_complete", sql`
      (${t.resultRevision} = 0 and ${t.resultOutcome} is null and ${t.resultReportedAt} is null and
       ${t.resultChallengeClosesAt} is null and ${t.resultDisputedAt} is null and
       ${t.resultHomeScore} is null and ${t.resultAwayScore} is null and ${t.resultForfeitedSide} is null) or
      (${t.resultRevision} > 0 and (${t.resultOutcome} is not null or ${t.resultForfeitedSide} = 'both') and ${t.resultReportedAt} is not null and
       ${t.resultChallengeClosesAt} is not null)
    `),
    check("matches_result_score_complete", sql`
      (${t.resultHomeScore} is null and ${t.resultAwayScore} is null) or
      (${t.resultHomeScore} is not null and ${t.resultAwayScore} is not null and
       ${t.resultHomeScore} between 0 and 99 and ${t.resultAwayScore} between 0 and 99 and
       ((${t.resultHomeScore} > ${t.resultAwayScore} and ${t.resultOutcome} = 'home_win') or
        (${t.resultHomeScore} = ${t.resultAwayScore} and ${t.resultOutcome} = 'draw') or
        (${t.resultHomeScore} < ${t.resultAwayScore} and ${t.resultOutcome} = 'away_win')))
    `),
    // An off-app opponent (named, no squad on the app) may also carry a result (owner, 2026-10-14).
    check("matches_result_requires_accepted_squad_match", sql`
      ${t.resultRevision} = 0 or
      (${t.awaySquadId} is not null and ${t.awaySquadAcceptedAt} is not null and
       ${t.awaySquadDeclinedAt} is null and ${t.cancelledAt} is null) or
      (${t.awaySquadId} is null and ${t.cancelledAt} is null)
    `),
  ],
);

export const matchPlayers = pgTable(
  "match_players",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    matchId: uuid("match_id")
      .notNull()
      .references(() => matches.id, { onDelete: "cascade" }),
    /** Persisted home/away identity for squad matches; null for ordinary matches. */
    squadId: uuid("squad_id").references(() => squads.id),
    /** Null for web guests and host-added players with no account. */
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    guestName: text("guest_name"),
    guestSnap: text("guest_snap"),
    guestJerseyNo: integer("guest_jersey_no"),
    guestPreferredPosition: text("guest_preferred_position").$type<Position>(),
    /** Who brought them, for guests attached to a confirmed player. */
    invitedBy: uuid("invited_by").references(() => users.id),

    rsvp: text("rsvp").$type<Rsvp>().notNull(),
    rsvpAt: timestamp("rsvp_at", { withTimezone: true }).notNull().defaultNow(),
    firstCommittedAt: timestamp("first_committed_at", { withTimezone: true }),
    commitmentTracked: boolean("commitment_tracked").notNull().default(false),
    arrangedArrivalAt: timestamp("arranged_arrival_at", { withTimezone: true }),
    addedAfterFullTimeAt: timestamp("added_after_full_time_at", { withTimezone: true }),
    source: text("source").$type<PlayerSource>().notNull().default("app"),
    /**
     * Web guests start false and need host approval. Unverified players are counted
     * and displayed separately — they never inflate the headline confirmed number.
     */
    isVerified: boolean("is_verified").notNull().default(true),

    checkedInAt: timestamp("checked_in_at", { withTimezone: true }),
    /**
     * **"On my way", and when they said it — #273.**
     *
     * Two columns rather than one `expected_arrival_at`, because the squad is shown the answer
     * the player actually gave ("On my way · 10 min") and a single pre-computed instant cannot
     * say what was promised, only when it runs out. Keeping both means the strip can show the
     * promise, the time left, or that it has expired, without the server deciding which.
     *
     * Nothing clears these on arrival. `checked_in_at` and `attendance` already answer "are they
     * here", and a cleared ETA would erase the one fact worth keeping: somebody who said five
     * minutes three times and never came is exactly the signal the reliability maths is for.
     */
    onMyWayAt: timestamp("on_my_way_at", { withTimezone: true }),
    onMyWayEtaMin: integer("on_my_way_eta_min"),
    attendance: text("attendance").$type<Attendance>().notNull().default("unknown"),
    team: text("team").$type<Team>(),
    /** A discrete slot is position + one-based ordinal, e.g. the second defender. */
    lineupPosition: text("lineup_position").$type<Position>(),
    lineupOrdinal: integer("lineup_ordinal"),
    createdAt,
    updatedAt,
  },
  (t) => [
    // A user appears at most once per match. Guests (null user_id) are exempt —
    // Postgres treats NULLs as distinct in a unique index, which is what we want.
    uniqueIndex("match_players_match_user_idx").on(t.matchId, t.userId),
    index("match_players_match_idx").on(t.matchId),
    index("match_players_match_squad_idx").on(t.matchId, t.squadId),
    index("match_players_user_idx").on(t.userId),
    uniqueIndex("match_players_lineup_slot_idx").on(
      t.matchId,
      t.team,
      t.lineupPosition,
      t.lineupOrdinal,
    ),
    check(
      "match_players_lineup_slot_complete",
      sql`(${t.team} is null and ${t.lineupPosition} is null and ${t.lineupOrdinal} is null) or (${t.team} is not null and ${t.lineupPosition} is not null and ${t.lineupOrdinal} > 0)`,
    ),
    /**
     * Both or neither, and only the three ETAs the owner offers — #273. Modelled on the lineup
     * slot check above for the same reason: a stated ETA with no timestamp cannot be aged out,
     * and a timestamp with no ETA cannot be displayed, so either half alone is a row the feature
     * has no way to read. The value check is here rather than only in app code because this is
     * the one place a bad write cannot get past.
     */
    check(
      "match_players_on_my_way_complete",
      sql`(${t.onMyWayAt} is null and ${t.onMyWayEtaMin} is null) or (${t.onMyWayAt} is not null and ${t.onMyWayEtaMin} in (5, 10, 20))`,
    ),
  ],
);

export const matchRoles = pgTable(
  "match_roles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    matchId: uuid("match_id")
      .notNull()
      .references(() => matches.id, { onDelete: "cascade" }),
    kind: text("kind").$type<RoleKind>().notNull(),
    /** A match cannot reach `locked` while a required role is unclaimed. */
    isRequired: boolean("is_required").notNull().default(false),
    claimedBy: uuid("claimed_by").references(() => users.id, {
      onDelete: "set null",
    }),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    createdAt,
  },
  (t) => [uniqueIndex("match_roles_match_kind_idx").on(t.matchId, t.kind)],
);

/* ------------------------------------------------------------------ *
 * Ratings
 * ------------------------------------------------------------------ */

export const ratings = pgTable(
  "ratings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    matchId: uuid("match_id")
      .notNull()
      .references(() => matches.id, { onDelete: "cascade" }),
    raterId: uuid("rater_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    rateeId: uuid("ratee_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),

    /**
     * **Widened from `integer` on 2026-08-25, owner-authorised.**
     *
     * The engine scale runs 50–99, so an integer column offered exactly 50 distinct values. That
     * was enough while a rating was one of 41 star values (1.0–5.0 in tenths), and it is why
     * `engineScoreToRatingStars` could promise a lossless round trip. The owner's typed `x.x`
     * input needs 0.05-star increments — 81 values — and 81 does not fit in 50: measured, 31 of
     * them collided, so somebody typing `2.1` would come back to `2.2`.
     *
     * The limit was the column, not the arithmetic. Widening changes no stored value, since every
     * integer is already exactly representable here.
     */
    overall: doublePrecision("overall").notNull(),
    note: text("note"),

    // Reserved for a possible future split into attributes if single-number ratings
    // compress toward 80. Unused in v1 — see PLAN.md §8.
    pace: integer("pace"),
    shooting: integer("shooting"),
    passing: integer("passing"),
    defending: integer("defending"),
    physical: integer("physical"),
    gk: integer("gk"),

    createdAt,
    /** Null until the double-blind window closes and everything opens at once. */
    revealedAt: timestamp("revealed_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("ratings_match_rater_ratee_idx").on(
      t.matchId,
      t.raterId,
      t.rateeId,
    ),
    index("ratings_ratee_idx").on(t.rateeId),
  ],
);

/** One optional, changeable post-match MVP ballot per authenticated participant. */
export const matchMvpVotes = pgTable(
  "match_mvp_votes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    matchId: uuid("match_id")
      .notNull()
      .references(() => matches.id, { onDelete: "cascade" }),
    voterId: uuid("voter_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Match-player identity deliberately supports accountless guests as candidates. */
    candidateMatchPlayerId: uuid("candidate_match_player_id")
      .notNull()
      .references(() => matchPlayers.id, { onDelete: "cascade" }),
    createdAt,
    updatedAt,
  },
  (t) => [
    uniqueIndex("match_mvp_votes_match_voter_idx").on(t.matchId, t.voterId),
    index("match_mvp_votes_match_candidate_idx").on(t.matchId, t.candidateMatchPlayerId),
  ],
);

/** Immutable winners materialized when the shared ratings/MVP reveal settles. */
export const matchMvpAwards = pgTable(
  "match_mvp_awards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    matchId: uuid("match_id")
      .notNull()
      .references(() => matches.id, { onDelete: "cascade" }),
    candidateMatchPlayerId: uuid("candidate_match_player_id")
      .notNull()
      .references(() => matchPlayers.id, { onDelete: "cascade" }),
    /** Internal settlement evidence. Client contracts never expose vote totals. */
    voteCount: integer("vote_count").notNull(),
    awardedAt: timestamp("awarded_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    uniqueIndex("match_mvp_awards_match_candidate_idx").on(t.matchId, t.candidateMatchPlayerId),
    index("match_mvp_awards_candidate_idx").on(t.candidateMatchPlayerId),
  ],
);

/** Audit trail of every rating movement, so a player can see why their number moved. */
export const ratingHistory = pgTable(
  "rating_history",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    matchId: uuid("match_id")
      .notNull()
      .references(() => matches.id, { onDelete: "cascade" }),
    before: doublePrecision("before").notNull(),
    after: doublePrecision("after").notNull(),
    matchScore: doublePrecision("match_score").notNull(),
    raterCount: integer("rater_count").notNull(),
    /**
     * Spread of the ratings given in this match. Watch this over time: if it collapses,
     * transparency is compressing everyone toward 80 and it's time to split into
     * attributes. See PLAN.md §8.
     */
    ratingsStdDev: doublePrecision("ratings_std_dev"),
    createdAt,
  },
  (t) => [uniqueIndex("rating_history_user_match_idx").on(t.userId, t.matchId)],
);

/* ------------------------------------------------------------------ *
 * Trust
 * ------------------------------------------------------------------ */

export const attendanceReports = pgTable(
  "attendance_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    matchId: uuid("match_id")
      .notNull()
      .references(() => matches.id, { onDelete: "cascade" }),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    reporterId: uuid("reporter_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").$type<ReportKind>().notNull(),
    createdAt,
  },
  (t) => [
    // One report per reporter per subject per match — you may flag or vouch, not both,
    // and not twice.
    uniqueIndex("attendance_reports_unique_idx").on(
      t.matchId,
      t.subjectId,
      t.reporterId,
    ),
    index("attendance_reports_subject_idx").on(t.subjectId),
  ],
);

/* ------------------------------------------------------------------ *
 * Public-safety moderation
 * ------------------------------------------------------------------ */

export type ModerationReportCategory =
  | "abusive_content"
  | "harassment"
  | "impersonation"
  | "spam"
  | "other";
export type ModerationReportStatus = "open" | "reviewing" | "resolved" | "dismissed";

/** Durable user/squad/match/venue reports. Exactly one target is populated on every row. */
export const moderationReports = pgTable(
  "moderation_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reporterId: uuid("reporter_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // Deliberately retained as identifiers if a target is ever hard-deleted. Account deletion
    // normally anonymises in place, but a moderation audit must not disappear or become an
    // invalid zero-target row if an operator later performs a true purge.
    targetUserId: uuid("target_user_id"),
    targetSquadId: uuid("target_squad_id"),
    targetMatchId: uuid("target_match_id"),
    targetVenueId: uuid("target_venue_id"),
    // Evidence captured at submission time so a later rename cannot erase what was reported.
    targetLabel: text("target_label").notNull(),
    category: text("category").$type<ModerationReportCategory>().notNull(),
    details: text("details"),
    status: text("status").$type<ModerationReportStatus>().notNull().default("open"),
    reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    resolutionNote: text("resolution_note"),
    createdAt,
    updatedAt,
  },
  (t) => [
    index("moderation_reports_status_created_idx").on(t.status, t.createdAt),
    index("moderation_reports_reporter_idx").on(t.reporterId),
    index("moderation_reports_target_user_idx").on(t.targetUserId),
    index("moderation_reports_target_squad_idx").on(t.targetSquadId),
    index("moderation_reports_target_match_idx").on(t.targetMatchId),
    index("moderation_reports_target_venue_idx").on(t.targetVenueId),
    uniqueIndex("moderation_reports_open_user_idx")
      .on(t.reporterId, t.targetUserId, t.category)
      .where(sql`${t.targetUserId} is not null and ${t.status} in ('open', 'reviewing')`),
    uniqueIndex("moderation_reports_open_squad_idx")
      .on(t.reporterId, t.targetSquadId, t.category)
      .where(sql`${t.targetSquadId} is not null and ${t.status} in ('open', 'reviewing')`),
    uniqueIndex("moderation_reports_open_match_idx")
      .on(t.reporterId, t.targetMatchId, t.category)
      .where(sql`${t.targetMatchId} is not null and ${t.status} in ('open', 'reviewing')`),
    uniqueIndex("moderation_reports_open_venue_idx")
      .on(t.reporterId, t.targetVenueId, t.category)
      .where(sql`${t.targetVenueId} is not null and ${t.status} in ('open', 'reviewing')`),
    check(
      "moderation_reports_one_target",
      sql`((${t.targetUserId} is not null)::int + (${t.targetSquadId} is not null)::int + (${t.targetMatchId} is not null)::int + (${t.targetVenueId} is not null)::int) = 1`,
    ),
    check(
      "moderation_reports_not_self",
      sql`${t.targetUserId} is null or ${t.targetUserId} <> ${t.reporterId}`,
    ),
  ],
);

/** Product feedback and bug reports. The opaque key exists only to enforce submission pacing. */
export const feedbackSubmissions = pgTable(
  "feedback_submissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
    text: text("text").notNull(),
    appVersion: text("app_version").notNull(),
    platform: text("platform").$type<"ios" | "android" | "web">().notNull(),
    /** HMAC of the account id or proxy-provided client IP; never the raw address. */
    rateLimitKey: text("rate_limit_key").notNull(),
    /** Twenty-minute UTC bucket. The unique index makes concurrent pacing atomic. */
    rateLimitBucket: timestamp("rate_limit_bucket", { withTimezone: true }).notNull(),
    createdAt,
  },
  (t) => [
    index("feedback_submissions_created_idx").on(t.createdAt),
    index("feedback_submissions_author_idx").on(t.authorId, t.createdAt),
    uniqueIndex("feedback_submissions_rate_bucket_idx").on(t.rateLimitKey, t.rateLimitBucket),
    check("feedback_submissions_platform_valid", sql`${t.platform} in ('ios', 'android', 'web')`),
  ],
);

/** Directional user blocks. Reads treat either direction as closed for direct interaction. */
export const userBlocks = pgTable(
  "user_blocks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    blockerId: uuid("blocker_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    blockedUserId: uuid("blocked_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt,
  },
  (t) => [
    uniqueIndex("user_blocks_pair_idx").on(t.blockerId, t.blockedUserId),
    index("user_blocks_blocked_idx").on(t.blockedUserId),
    check("user_blocks_not_self", sql`${t.blockerId} <> ${t.blockedUserId}`),
  ],
);

/**
 * Append-only event log. Reliability is always *derived* from this, never stored as an
 * editable number — that keeps it recomputable, auditable and impossible to fudge.
 */
export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: text("kind").notNull(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    matchId: uuid("match_id").references(() => matches.id, {
      onDelete: "cascade",
    }),
    payload: jsonb("payload"),
    createdAt,
  },
  (t) => [
    index("events_user_idx").on(t.userId),
    index("events_match_idx").on(t.matchId),
    index("events_kind_idx").on(t.kind),
  ],
);

/* ------------------------------------------------------------------ *
 * Push
 * ------------------------------------------------------------------ */

export const pushTokens = pgTable(
  "push_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    platform: text("platform").$type<"ios" | "android">().notNull(),
    /** Null means a pre-CV-181 installation and therefore an always-playing client. */
    clientBuild: text("client_build"),
    createdAt,
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index("push_tokens_user_idx").on(t.userId)],
);

/**
 * Browser Push API destinations are not native device tokens. The endpoint and both key values
 * form one credential, so they stay together in a separate table with browser-specific expiry
 * and VAPID rotation state.
 */
export const webPushSubscriptions = pgTable(
  "web_push_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    expirationTime: timestamp("expiration_time", { withTimezone: true }),
    vapidKeyId: text("vapid_key_id").notNull(),
    userAgentFamily: text("user_agent_family")
      .$type<"chrome" | "edge" | "firefox" | "safari" | "other">(),
    createdAt,
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("web_push_subscriptions_user_idx").on(t.userId),
    index("web_push_subscriptions_expiry_idx").on(t.expirationTime),
    check("web_push_subscriptions_endpoint_length", sql`length(${t.endpoint}) between 1 and 2048`),
    check("web_push_subscriptions_p256dh_length", sql`length(${t.p256dh}) between 40 and 256`),
    check("web_push_subscriptions_auth_length", sql`length(${t.auth}) between 16 and 128`),
    check("web_push_subscriptions_vapid_key_id_length", sql`length(${t.vapidKeyId}) between 1 and 128`),
    check(
      "web_push_subscriptions_user_agent_family",
      sql`${t.userAgentFamily} is null or ${t.userAgentFamily} in ('chrome', 'edge', 'firefox', 'safari', 'other')`,
    ),
  ],
);

/**
 * Notifications withheld only because the account is in its other product mode.
 * Rows leave this queue only after APNs accepts a delivery in that mode.
 */
export const pendingModeNotifications = pgTable(
  "pending_mode_notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    mode: text("mode").$type<"playing" | "organizing">().notNull(),
    matchId: uuid("match_id").references(() => matches.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    body: text("body").notNull(),
    slug: text("slug").notNull(),
    category: text("category").$type<"match_calls" | "check_in" | "squad_reach" | "results" | "squad_admin">().notNull().default("match_calls"),
    createdAt,
  },
  (t) => [
    index("pending_mode_notifications_user_mode_idx").on(t.userId, t.mode, t.createdAt),
    check("pending_mode_notifications_mode", sql`${t.mode} in ('playing', 'organizing')`),
  ],
);

/** Item-10 private explicit choices only. The account revision is the durable
 * preference clock, so deleting/resetting an override cannot create an ABA hole. */
export const lineupPreferences = pgTable("lineup_preferences", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  matchId: uuid("match_id").notNull().references(() => matches.id, { onDelete: "cascade" }),
  squadId: uuid("squad_id").notNull().references(() => squads.id, { onDelete: "cascade" }),
  mode: text("mode").$type<"both" | "ours">().notNull(),
  updatedAt,
}, t => [
  uniqueIndex("lineup_preferences_user_match_side_idx").on(t.userId, t.matchId, t.squadId),
  check("lineup_preferences_mode", sql`${t.mode} IN ('both', 'ours')`),
]);
