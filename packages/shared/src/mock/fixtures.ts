import { PROVISIONAL_MATCHES, type Position, type SquadVisibility } from "../types";
import type { Competition, CompetitionFixture, MatchResult, SquadCrestChoice } from "../contract";
import { assignLineupSide, balanceLineup } from "../lineup";
import { roundRobin } from "../competition";
import type {
  SquadInvitation,
  MatchDetail,
  MatchPlayer,
  MatchRole,
  PlayerSummary,
  Venue,
} from "../contract";
import type { MatchOutcome } from "../reliability";
import { DEMO_SECOND_SQUAD_NAME, DEMO_SQUAD_NAME, LEGACY_SQUAD_HANDLE } from "../squad";
import { CURRENT_ONBOARDING_VERSION, TIMEZONE } from "../config";
import { demoAvatarUrl, type DemoAvatar } from "../avatar";

export type MockPlayerFixture = PlayerSummary & {
  showDayRating?: boolean;
  /** Private moderation state; absent legacy fixtures are active. */
  suspendedAt?: string | null;
  appMode?: "playing" | "organizing";
  /** Private first-answer marker; absent fixtures model a new server row that has not chosen yet. */
  appModeChosenAt?: string | null;
  lineupViewMode?: "both" | "ours";
  lineupViewRevision?: number;
  /** Private account preference; stripped from roster and player-card responses. */
  matchNotificationsEnabled: boolean;
  matchCallsNotificationsEnabled: boolean;
  checkInNotificationsEnabled: boolean;
  squadReachNotificationsEnabled: boolean;
  resultsNotificationsEnabled: boolean;
  squadAdminNotificationsEnabled: boolean;
  /** Private global opponent-rating consent; absent legacy fixtures safely mean false. */
  allowCrossSquadRatings?: boolean;
  /** Private account setting; stripped from roster and player-card responses. */
  visibility: "public" | "private";
  /** Private first-run state; fixtures model established accounts by default. */
  onboardingVersion: number;
  history: MatchOutcome[];
};

/**
 * A device registered for push, as the mock holds it.
 *
 * Keyed on `token` rather than `userId`, mirroring the unique index in `schema.ts`: a token
 * belongs to a device, and the person signed in on that device can change.
 */
export type MockPushToken = {
  token: string;
  platform: "ios" | "android";
  userId: string;
  lastSeenAt: string;
};

/** A private mock-side row; the engine score is never returned by the submission route. */
export type MockRating = {
  firstSubmittedAt?: string;
  submittedAt?: string;
  matchId: string;
  raterId: string;
  rateeId: string;
  stars: number;
  overall: number;
};

export type MockLineupNotification = {
  matchId: string;
  kind: "released" | "updated" | "changed_in_play";
  userIds: string[];
};

/** Private mock equivalent of the server's append-only `events` rows used by the organiser trail. */
export type MockOrganizerTrailEvent = {
  matchId: string;
  kind: string;
  userId: string | null;
  payload: Record<string, unknown> | null;
  createdAt: string;
};

/**
 * A squad and its membership, as the mock holds them.
 *
 * Membership is a list of user ids rather than a join table because the mock has no
 * relational layer to model one — what has to be faithful is the *rule*, not the storage.
 * `schema.ts` uses a unique `(squad_id, user_id)` index; the mock's equivalent is that
 * `memberIds` never contains a duplicate, which `joinSquad` guarantees.
 */
/** An invitation as the mock holds it: the answer state, plus the view a screen reads. */
export type MockSquadInvitation = {
  id: string;
  inviteeId: string;
  status: "pending" | "accepted" | "declined";
  view: SquadInvitation;
};

export type MockSquad = {
  id: string;
  name: string;
  handle: string;
  /** Mirrors the crest columns as the contract shape. Null is the ordinary state — initials. */
  crest: SquadCrestChoice | null;
  visibility: SquadVisibility;
  visibilityChangedBy: string | null;
  visibilityChangedAt: string | null;
  /** The zone this squad kickoffs are read in — mirrors `squads.timezone`. */
  timezone: string;
  /**
   * The creator, who is the squad owner for rename and archive — and explicitly *not* an
   * admission role: visibility controls joining, not ownership. Held here because `Squad.isOwner`
   * is viewer-relative on the wire, so the mock needs the fact to compute it from.
   */
  createdBy: string;
  memberIds: string[];
  /** Roles are sparse for backwards-compatible fixtures: creator implies owner, others member. */
  memberRoles?: Record<string, "owner" | "manager" | "member">;
  archivedAt: string | null;
  /** Optional for legacy fixtures; a non-null value mirrors server moderation suspension. */
  suspendedAt?: string | null;
};

export type MockCompetition = {
  organizerUserId: string;
  competition: Competition;
  fixtures: CompetitionFixture[];
};

export type MockState = {
  displayedBadges?: Record<string, 'founder' | 'recruiter'>;
  recruitRewardEarlyExits?: string[];
  recruitingDeductions?: Array<{ userId: string; matchId: string; id: string }>;
  recruitingSeen?: Record<string, string[]>;
  ratingScreenSeen?: Array<{ matchId: string; userId: string; candidateUserIds: string[]; at: string }>;
  referralData?: import('./referrals').MockReferralData;
  /** Private counterpart of saved rating_history inputs, never part of player or match DTOs. */
  ratingHistory?: Array<{ matchId: string; userId: string; before: number; matchScore: number }>;
  /** Route check-in provenance; attendance rows alone never earn an OG badge. */
  selfCheckIns?: Array<{ userId: string; at: string }>;
  /** MVP ballot candidate match-player id, keyed by `${matchId}:${voterUserId}`. */
  mvpVotes?: Record<string, string>;
  /** Pending organiser offers are private workflow state, not part of the match wire shape. */
  organizerOffers?: Record<string, string>;
  /** Mock-only storage mirror of matches.result_reported_by, keyed by match id. */
  resultReportedBy?: Record<string, string>;
  /** Mock-only push outbox used to prove recipient and no-op parity with the server. */
  lineupNotifications?: MockLineupNotification[];
  lineupPreferences?: Array<{ userId: string; matchId: string; squadId: string; mode: "both" | "ours" }>;
  organizerTrailEvents?: MockOrganizerTrailEvent[];
  currentUserId: string;
  players: MockPlayerFixture[];
  matches: MatchDetail[];
  squads: MockSquad[];
  competitions?: MockCompetition[];
  /**
   * CV-77. Empty by default and that is the point: most people have no invitation waiting, so a
   * screen built against this mock sees the empty state unless a test seeds one.
   */
  squadInvitations: MockSquadInvitation[];
  /**
   * Accounts that have been deleted — CV-57. **Anonymise in place leaves every roster and
   * membership row where it was**, so nothing else in this state distinguishes a tombstone
   * from a member. This stands in for the server's `accounts` row, which is what production
   * asks; without it a mock would hand a match to somebody who no longer exists, and a screen
   * could be built against behaviour the server refuses.
   */
  deletedUserIds: string[];
  /**
   * **CV-154. When each match's ratings were revealed, keyed by match id.**
   *
   * **This exists because the mock disagreed with the server about what "revealed" means.** The
   * server asks `matches.ratingsRevealedAt !== null` — a timestamp that has nothing to do with
   * status. The mock asked `status === "settled"`, and **no home list renders a settled match**:
   * `orderMatches` drops everything `isFinished` and `recentMatches` admits `completed` only. So
   * a revealed rating was reachable in production and unreachable in the demo, for a reason that
   * looked like product design and was actually a fixture detail.
   *
   * Mirrors the server's column rather than approximating it, so the two cannot drift again.
   * `MatchDetail` is the wire type and carries no such field, which is why this sits on the state.
   */
  ratingsRevealedAt: Record<string, string>;
  pushTokens: MockPushToken[];
  ratings: MockRating[];
  /**
   * Review-only equivalent of the server's `CHECKIN_GEOFENCE_BYPASS`.
   *
   * Optional so ordinary fixtures and hand-built test states stay strict by default. The running
   * fictional demo enables it because a reviewer cannot be expected to stand at a Grand Rapids
   * venue; the response still says verification was skipped rather than pretending they were
   * inside the radius.
   */
  checkInGeofenceBypass?: boolean;
  now: Date;
};

const playerIds = Array.from(
  { length: 14 },
  (_, index) => `10000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
);

const matchIds = Array.from(
  { length: 5 },
  (_, index) => `20000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
);

const phiChiField: Venue = {
  id: "30000000-0000-4000-8000-000000000001",
  name: "Phi Chi Field",
  area: "Calvin University",
  lat: 42.928627,
  lng: -85.58033,
  checkinRadiusM: 120,
};

const eastBeltlineField: Venue = {
  id: "30000000-0000-4000-8000-000000000002",
  name: "East Beltline Field (DeVos)",
  area: "Calvin University",
  lat: 42.930847,
  lng: -85.5826,
  checkinRadiusM: 120,
};

const grandvilleHighSchool: Venue = {
  id: "30000000-0000-4000-8000-000000000003",
  name: "Grandville High School",
  area: "Grandville, MI",
  lat: 42.878647,
  lng: -85.767301,
  checkinRadiusM: 220,
};

export const fixtureVenues = [
  phiChiField,
  eastBeltlineField,
  grandvilleHighSchool,
] as const satisfies readonly Venue[];

function fixtureVenue(matchIndex: number): Venue {
  switch (matchIndex % fixtureVenues.length) {
    case 0:
      return phiChiField;
    case 1:
      return eastBeltlineField;
    default:
      return grandvilleHighSchool;
  }
}

const HOUR = 60 * 60 * 1_000;
const DAY = 24 * HOUR;

/**
 * Every instant in this file, expressed as an offset from one anchor.
 *
 * **They used to be five hardcoded strings, and they expired.** `2026-08-15T20:00:00.000Z`
 * was the first kickoff; once that afternoon passed, mock mode rendered a "next match" that
 * had already started — on a screen whose entire job is answering "is there a ball on".
 * The date only ever recedes, so it could not come back on its own.
 *
 * The offsets are exactly what the old literals encoded, so a caller passing the historic
 * anchor gets byte-identical data. That is deliberate: it means every existing test keeps
 * its determinism and none of them had to be touched to fix this.
 *
 * 20:00Z is 4:00 PM in America/Detroit, so `+3 days 5 hours` lands the first kickoff on a
 * plausible local evening rather than at noon.
 */
type FixtureClock = {
  now: Date;
  baseKickoff: Date;
  rsvpAt: string;
  guestRsvpAt: string;
  lockedAt: string;
};

function fixtureClock(anchor: Date): FixtureClock {
  const at = (offsetMs: number) => new Date(anchor.getTime() + offsetMs);
  return {
    now: new Date(anchor),
    baseKickoff: at(3 * DAY + 5 * HOUR),
    rsvpAt: at(-3 * HOUR).toISOString(),
    guestRsvpAt: at(-2 * HOUR).toISOString(),
    // Derived rather than pinned. As a literal three days before the old base, it would
    // have survived a naive fix and left a match locked years before it was played.
    lockedAt: at(-HOUR).toISOString(),
  };
}

/**
 * The anchor the fixtures were written against.
 *
 * Kept as the default so `createFixtureState()` stays deterministic for tests. The running
 * app passes a real clock instead — see `createFixtureState`.
 */
export const FIXTURE_ANCHOR = new Date("2026-08-12T15:00:00.000Z");

function fixtureId(group: number, item: number): string {
  return `${group}0000000-0000-4000-8000-${String(item).padStart(12, "0")}`;
}

function finalCompetitionResult(
  outcome: MatchResult["outcome"], homeScore: number | null, awayScore: number | null,
  forfeitedSide: MatchResult["forfeitedSide"] = null,
): MatchResult {
  return {
    status: "final", reportClosesAt: "2026-09-01T12:00:00.000Z", revision: 1,
    outcome, forfeitedSide, homeScore, awayScore,
    reportedAt: "2026-09-01T12:00:00.000Z", challengeClosesAt: "2026-09-04T12:00:00.000Z",
    disputeWindowOpen: false, disputedBySide: null, forfeitSuggestedFor: [],
  };
}

function reviewCompetitions(squads: readonly MockSquad[], organizerUserId: string, anchor: Date): MockCompetition[] {
  const extra = [
    [fixtureId(6, 90), "Caledonia City"],
    [fixtureId(6, 91), "Heritage Athletic"],
    [fixtureId(6, 92), "West End FC"],
    [fixtureId(6, 93), "Ada United"],
    [fixtureId(6, 94), "Creston Rovers"],
    [fixtureId(6, 95), "Fulton Athletic"],
    [fixtureId(6, 96), "Garfield Park"],
    [fixtureId(6, 97), "Highland FC"],
    [fixtureId(6, 98), "John Ball City"],
    [fixtureId(6, 99), "Kentwood Town"],
    [fixtureId(6, 100), "Midtown Wanderers"],
  ] as const;
  const entrants = [...squads.slice(0, 5).map(squad => ({
    id: squad.id, name: squad.name, crest: squad.crest ?? null,
  })), ...extra.map(([id, name]) => ({ id, name, crest: null }))];
  const entry = (index: number) => ({
    squadId: entrants[index]!.id, squadName: entrants[index]!.name,
    crest: entrants[index]!.crest, seed: index + 1,
    status: "accepted" as const,
  });
  // Real demo venues in turn, not a placeholder: "Test Pitch" showed in the App Store screenshots.
  const venueFor = (index: number) => fixtureVenues[index % fixtureVenues.length]!.name;
  const kickoff = (days: number) => new Date(anchor.getTime() + days * 86_400_000).toISOString();
  const leagueEntries = Array.from({ length: 6 }, (_, index) => entry(index));
  const leagueFixtures = roundRobin(leagueEntries.map(row => row.squadId)).filter(row => row.round <= 2)
    .map((pairing, index): CompetitionFixture => ({
      matchId: fixtureId(4, 901 + index), slug: `review-league-${index + 1}`, round: pairing.round,
      homeSquadId: pairing.homeSquadId, awaySquadId: pairing.awaySquadId,
      kickoffAt: kickoff(-8 + index), venueName: venueFor(index),
      result: index === 0 ? finalCompetitionResult("draw", 1, 1)
        : index === 1 ? finalCompetitionResult("away_win", null, null, "home")
        : finalCompetitionResult("home_win", 2, 0),
      counted: true, tiebreakWinnerSquadId: null,
    }));

  const cupEntries = Array.from({ length: 8 }, (_, index) => entry(index));
  const quarterFinalSeeds = [[1, 8], [4, 5], [2, 7], [3, 6]] as const;
  const quarterFinals = quarterFinalSeeds.map(([homeSeed, awaySeed], index): CompetitionFixture => ({
    matchId: fixtureId(4, 920 + index), slug: `review-cup-quarter-final-${index + 1}`, round: 1,
    homeSquadId: cupEntries[homeSeed - 1]!.squadId, awaySquadId: cupEntries[awaySeed - 1]!.squadId,
    kickoffAt: kickoff(-4 + index), venueName: venueFor(index),
    result: index === 1 ? finalCompetitionResult("draw", 2, 2) : finalCompetitionResult("home_win", 2, 0),
    counted: true,
    tiebreakWinnerSquadId: index === 1 ? cupEntries[4]!.squadId : null,
  }));
  const semiFinalSeeds = [[1, 5], [2, 3]] as const;
  const semiFinals: CompetitionFixture[] = semiFinalSeeds.map((seeds, index) => {
    const homeSeed = seeds[0];
    const awaySeed = seeds[1];
    return {
      matchId: fixtureId(4, 930 + index), slug: `review-cup-semi-final-${index + 1}`, round: 2,
      homeSquadId: cupEntries[homeSeed - 1]!.squadId, awaySquadId: cupEntries[awaySeed - 1]!.squadId,
      kickoffAt: kickoff(3 + index), venueName: venueFor(index), result: null, counted: false,
      tiebreakWinnerSquadId: null,
    };
  });

  // Review-only four-round bracket: the first round is decided and the quarter-finals are active,
  // so the 390 px demo can prove it opens with the current round and its successor in view.
  const sixteenEntries = Array.from({ length: 16 }, (_, index) => entry(index));
  const roundOfSixteenSeeds = [[1, 16], [8, 9], [4, 13], [5, 12], [2, 15], [7, 10], [3, 14], [6, 11]] as const;
  const roundOfSixteen = roundOfSixteenSeeds.map(([homeSeed, awaySeed], index): CompetitionFixture => ({
    matchId: fixtureId(4, 940 + index), slug: `review-sixteen-round-one-${index + 1}`, round: 1,
    homeSquadId: sixteenEntries[homeSeed - 1]!.squadId, awaySquadId: sixteenEntries[awaySeed - 1]!.squadId,
    kickoffAt: kickoff(-6 + index), venueName: venueFor(index),
    result: finalCompetitionResult("home_win", 2, 0), counted: true, tiebreakWinnerSquadId: null,
  }));
  const sixteenQuarterFinalSeeds = [[1, 8], [4, 5], [2, 7], [3, 6]] as const;
  const sixteenQuarterFinals = sixteenQuarterFinalSeeds.map(([homeSeed, awaySeed], index): CompetitionFixture => ({
    matchId: fixtureId(4, 950 + index), slug: `review-sixteen-quarter-final-${index + 1}`, round: 2,
    homeSquadId: sixteenEntries[homeSeed - 1]!.squadId, awaySquadId: sixteenEntries[awaySeed - 1]!.squadId,
    kickoffAt: kickoff(5 + index), venueName: venueFor(index), result: null, counted: false,
    tiebreakWinnerSquadId: null,
  }));

  return [
    {
      organizerUserId,
      competition: {
        id: fixtureId(3, 901), name: "Autumn League", format: "league", status: "in_play",
        entries: leagueEntries,
      },
      fixtures: leagueFixtures,
    },
    {
      organizerUserId,
      competition: {
        id: fixtureId(3, 902), name: "Campus Cup", format: "knockout", status: "in_play",
        entries: cupEntries,
      },
      fixtures: [...quarterFinals, ...semiFinals],
    },
    {
      organizerUserId,
      competition: {
        id: fixtureId(3, 903), name: "Sixteen Squad Cup", format: "knockout", status: "in_play",
        entries: sixteenEntries,
      },
      fixtures: [...roundOfSixteen, ...sixteenQuarterFinals],
    },
  ];
}

/**
 * The one squad every fixture match belongs to, declared once.
 *
 * Both the `squads` row and the `squad` on each `MatchDetail` are built from this. Writing
 * the id and name twice is how a mock ends up with a match pointing at a squad the same
 * state does not contain — a disagreement no type can catch, since both halves are valid on
 * their own. That duplication is CN-16's open finding and it has cost this repo five
 * instances already.
 *
 * Group 6 continues the file's convention: 1 is players, 2 is matches, 5 is the guest.
 */
/**
 * **CV-155. The demo squads wear crests, because a demo of a crest feature should have one.**
 *
 * Both squads shipped `crest: null`, so every squad surface in the fictional world rendered
 * initials — including the crest gallery's own subject. The colours are the pair a person would
 * plausibly pick rather than the showcase defaults, so the demo shows a *chosen* crest and not a
 * preset that happens to be first.
 *
 * Declared here with the ref rather than beside the squad record, for the reason the comment on
 * that record already gives: one source means the match's squad ref and the squad itself cannot
 * disagree, which is the drift CV-143 and the 2026-08-26 crest report both came from.
 */
const DEMO_SQUAD_CREST = { id: "lion", primary: "crimson", secondary: "gold" } as const;
const DEMO_SECOND_SQUAD_CREST = { id: "eagle", primary: "royal", secondary: "white" } as const;
/** Knollcrest United, Northgate Athletic and Lakeshore FC — distinct from the two demo squads and each other. */
const OPPONENT_CRESTS = [
  { id: "wolf", primary: "navy", secondary: "sky" },
  { id: "bull", primary: "forest", secondary: "gold" },
  { id: "flame", primary: "teal", secondary: "orange" },
] as const;

const FIXTURE_SQUAD_REF = { id: fixtureId(6, 1), name: DEMO_SQUAD_NAME, timezone: TIMEZONE, crest: DEMO_SQUAD_CREST } as const;

function history(clock: FixtureClock, showPattern: boolean[]): MatchOutcome[] {
  return showPattern.map((showed, index) => {
    const kickoffAt = new Date(clock.baseKickoff.getTime() - (index + 1) * 7 * DAY);
    return {
      kickoffAt,
      attendance: showed ? (index % 3 === 0 ? "late" : "present") : "no_show",
      checkedInAt: showed
        ? new Date(kickoffAt.getTime() + (index % 3 === 0 ? 9 : -4) * 60_000)
        : null,
    };
  });
}

const playerSpecs = [
  ["Marcus Hale", "marcush", ["mid"], 8, "always", [true, true, true, true, true, true]],
  ["Danny Okafor", "dannyo", ["fwd"], 9, "always", [true, true, true, true, true]],
  ["Theo Brandt", "theob", ["mid", "fwd"], 10, "always", [true, true, true, true]],
  ["Sam Whitaker", "samw", ["def"], 4, "always", [true, true, true, true, true, true]],
  ["Ellis Park", "ellisp", ["gk"], 1, "usually", [true, true, false, true, true]],
  ["Jonah Reyes", "jonahr", ["def", "mid"], 6, "usually", [true, false, true, true]],
  ["Caleb Nwosu", "calebn", ["fwd"], 11, "always", [true, true, true, true]],
  ["Isaac Lindqvist", "isaacl", ["def"], 3, "usually", [true, true, false, true]],
  ["Owen Delgado", "owend", ["mid"], 7, "always", [true, true, true]],
  ["Tobias Meyer", "tobiasm", ["def", "mid"], 5, "usually", [true, false, true]],
  ["Riley Chen", "rileyc", ["fwd"], 14, "flaky", [false, true, false, false]],
  ["Andre Boone", "andreb", ["def"], 2, "always", [true, true, true]],
  ["Miles Ferreira", "milesf", ["mid"], 18, "new", []],
  ["Gabe Vandermolen", "gabev", ["fwd"], 21, "new", []],
] as const;

const PLAYER_AVATARS = {
  "Marcus Hale": "marcus-hale",
  "Danny Okafor": "danny-okafor",
  "Theo Brandt": "theo-brandt",
  "Sam Whitaker": "sam-whitaker",
  "Ellis Park": "ellis-park",
  "Jonah Reyes": "jonah-reyes",
  "Caleb Nwosu": "caleb-nwosu",
  "Isaac Lindqvist": "isaac-lindqvist",
  "Owen Delgado": "owen-delgado",
  "Tobias Meyer": "tobias-meyer",
  "Riley Chen": "riley-chen",
  "Andre Boone": "andre-boone",
  "Miles Ferreira": "miles-ferreira",
  "Gabe Vandermolen": "gabe-vandermolen",
} satisfies Record<(typeof playerSpecs)[number][0], DemoAvatar>;

function makePlayers(clock: FixtureClock): MockPlayerFixture[] {
  return playerSpecs.map(([displayName, snapHandle, positions, jerseyNo, badge, pattern], index) => ({
    id: playerIds[index] ?? fixtureId(1, index + 1),
    displayName,
    nickname: null,
    avatarUrl: demoAvatarUrl(PLAYER_AVATARS[displayName]),
    snapHandle,
    positions: [...positions],
    jerseyNo,
    /**
     * CV-110. The first four fixture players are founding members so the demo shows the badge
     * both present and absent — a fixture where everyone qualifies proves nothing about a rule
     * whose whole job is telling two groups apart.
     */
    isFoundingMember: index < 4,
    // Founders who have already checked in once, so the demo shows the revealed state.
    ogBadgeRevealedAt: index < 4 ? clock.lockedAt : null,
    rating: index < 12 ? 76 + (index % 8) * 2 : 80,
    isProvisional: pattern.length < PROVISIONAL_MATCHES,
    matchesPlayed: pattern.length,
    badge,
    showRate: pattern.length === 0 ? null : badge === "flaky" ? 0.62 : badge === "usually" ? 0.78 : 0.94,
    punctualityMinutes: pattern.length === 0 ? null : index % 3 === 0 ? 9 : -4,
    matchNotificationsEnabled: true,
    matchCallsNotificationsEnabled: true,
    checkInNotificationsEnabled: true,
    squadReachNotificationsEnabled: true,
    resultsNotificationsEnabled: true,
    squadAdminNotificationsEnabled: true,
    appMode: "playing",
    allowCrossSquadRatings: false,
    visibility: "public",
    onboardingVersion: CURRENT_ONBOARDING_VERSION,
    history: history(clock, [...pattern]),
  }));
}

function rosterPlayer(
  clock: FixtureClock,
  players: MockPlayerFixture[],
  playerIndex: number,
  rsvp: MatchPlayer["rsvp"],
  options: Partial<MatchPlayer> = {},
): MatchPlayer {
  const player = players[playerIndex];
  if (!player) {
    throw new Error(`Missing fixture player ${playerIndex}`);
  }

  return {
    id: `40000000-0000-4000-8000-${String(playerIndex + 1).padStart(12, "0")}`,
    userId: player.id,
    displayName: player.displayName,
    avatarUrl: player.avatarUrl,
    rsvp,
    rsvpAt: clock.rsvpAt,
    source: "app",
    isVerified: true,
    checkedInAt: null,
    attendance: "unknown",
    team: null,
    lineupSlot: null,
    badge: player.badge,
    preferredPositions: [...player.positions],
    ...options,
  };
}

function role(
  kind: MatchRole["kind"],
  isRequired: boolean,
  player?: MockPlayerFixture,
): MatchRole {
  return {
    kind,
    isRequired,
    claimedBy: player ? { id: player.id, displayName: player.displayName } : null,
  };
}

function makeMatch(
  clock: FixtureClock,
  players: MockPlayerFixture[],
  index: number,
  status: MatchDetail["status"],
  confirmed: number,
  options: {
    unclaimedBall?: boolean;
    guest?: boolean;
    minPlayers?: number;
    generatedLineup?: boolean;
    /**
     * **A lineup on a match that has not locked yet — the "Provisional" state.**
     *
     * `generatedLineup` also stamps `lockedAt`, which is right for a finished team sheet and
     * wrong for the demo's soonest matches: they are still filling, and forcing a lock to get a
     * populated pitch would make the fixture say two contradictory things at once. This produces
     * the lineup without the lock, which is a real product state rather than a fixture-only one
     * — `formation-pitch` labels exactly this case "Provisional" and keeps the pitch editable.
     */
    provisionalLineup?: boolean;
    /** A typed off-app opponent has no second roster, even in the seeded provisional sheet. */
    oneSideLineup?: boolean;
    teamMode?: MatchDetail["teamMode"];
  } = {},
): MatchDetail {
  const minPlayers = options.minPlayers ?? 10;
  const roster = Array.from({ length: confirmed }, (_, playerIndex) =>
    rosterPlayer(clock, players, playerIndex, playerIndex === confirmed - 1 && index === 1 ? "conditional" : "in"),
  );

  if (options.guest) {
    roster.push({
      id: "50000000-0000-4000-8000-000000000001",
      userId: null,
      displayName: "Trevor Bosch",
      avatarUrl: null,
      rsvp: "in",
      rsvpAt: clock.guestRsvpAt,
      source: "web_guest",
      isVerified: false,
      checkedInAt: null,
      attendance: "unknown",
      team: null,
      lineupSlot: null,
      badge: "new",
      preferredPositions: [],
    });
  }

  if (options.generatedLineup || options.provisionalLineup) {
    const candidates = roster.filter((player) => player.isVerified).map((player) => {
      const profile = players.find((candidate) => candidate.id === player.userId);
      return {
        playerId: player.id,
        rating: profile?.rating ?? null,
        positions: profile?.positions ?? [],
      };
    });
    const assignments = options.oneSideLineup ? assignLineupSide(candidates, "a")
      : balanceLineup(candidates);
    const byPlayer = new Map(assignments.map((assignment) => [assignment.playerId, assignment]));
    for (const player of roster) {
      const assignment = byPlayer.get(player.id);
      player.team = assignment?.team ?? null;
      player.lineupSlot = assignment?.slot ?? null;
    }
  }

  return {
    id: matchIds[index] ?? fixtureId(2, index + 1),
    slug: ["friday-fill", "one-more", "match-on", "need-two", "last-ball"][index] ?? `match-${index}`,
    status,
    squad: FIXTURE_SQUAD_REF,
    hostId: players[0]?.id ?? fixtureId(1, 1),
    venue: fixtureVenue(index),
    kickoffAt: new Date(clock.baseKickoff.getTime() + index * DAY).toISOString(),
    durationMin: 90,
    minPlayers,
    maxPlayers: 14,
    lockedAt: status === "locked" || options.generatedLineup ? clock.lockedAt : null,
    teamMode: options.teamMode ?? "none",
    notes: index === 0 ? "Bring water. Meet by the south goal." : null,
    counts: { confirmed: 0, guestsPending: 0, expectedTurnout: null, checkedIn: 0 },
    players: roster,
    ratingReceived: null,
    lineup: options.generatedLineup || options.provisionalLineup
      // A locked sheet was generated at lock; a provisional one was generated while people were
      // still answering, so it cannot borrow a lock timestamp the match does not have.
      ? (() => {
        const at = options.generatedLineup ? clock.lockedAt : clock.rsvpAt;
        return { revision: 1, generatedAt: at, updatedAt: at, generated: true, isStale: false, teamColours: { a: "green" as const, b: "white" as const } };
      })()
      : { revision: 0, generatedAt: null, updatedAt: null, generated: false, isStale: false, teamColours: { a: "green", b: "white" } },
    roles: [
      role("ball", true, options.unclaimedBall ? undefined : players[1]),
      role("cones", false, players[3]),
      role("bibs", false),
    ],
    viewer: {
      isHost: true,
      rsvp: roster[0]?.rsvp ?? null,
      canCheckIn: false,
      hasCheckedIn: false,
      canRate: false,
      hasRatedTeammates: false,
      attendance: "unknown" as const,
      ratingsGiven: [],
    },
  };
}

/**
 * Builds the demo world.
 *
 * **The anchor defaults to the historic one, and that is the whole compatibility story.**
 * Called bare, this returns exactly the data it always did, so every test that pins a
 * fixture instant keeps working and none had to be edited to fix CB-29. Called with a real
 * clock — which is what the running app does — the same world slides forward, so the "next
 * match" is always ahead of the person looking at it.
 *
 * Deliberately not `new Date()` by default. A fixture that moves on every run can hide an
 * off-by-one that a fixed one would catch, and a test that cannot pin its own clock is the
 * rot this task exists to remove rather than relocate.
 */
export function createFixtureState(anchor: Date = FIXTURE_ANCHOR): MockState {
  const clock = fixtureClock(anchor);
  const players = makePlayers(clock);
  return {
    currentUserId: players[0]?.id ?? fixtureId(1, 1),
    players,
    matches: [
      makeMatch(clock, players, 0, "filling", 6, { unclaimedBall: true, guest: true }),
      makeMatch(clock, players, 1, "filling", 9),
      makeMatch(clock, players, 2, "locked", 10),
      // The next-match fixture carries a generated formation so the default review surface
      // exercises the lineup-first state rather than only its placeholder.
      makeMatch(clock, players, 3, "at_risk", 8, { generatedLineup: true }),
    ],
    /**
     * One squad, holding everyone — the state migration `0001` leaves a real database in.
     *
     * Deliberately not two. A fixture with a second squad would make the multi-squad cases
     * pass without anyone building the selector, and this file's job is to describe where
     * the product *is*, not where it is going.
     */
    squadInvitations: [],
    squads: [
      {
        // Same source as the `squad` on every fixture match, so the two cannot disagree.
        id: FIXTURE_SQUAD_REF.id,
        name: FIXTURE_SQUAD_REF.name,
        handle: LEGACY_SQUAD_HANDLE,
        crest: FIXTURE_SQUAD_REF.crest,
        // The first player, who is also `currentUserId` — the legacy squad predates the
        // concept, so its owner is whoever the backfill attached it to.
        createdBy: players[0]?.id ?? fixtureId(1, 1),
        memberIds: players.map((player) => player.id),
        memberRoles: {
          [players[0]?.id ?? fixtureId(1, 1)]: "owner",
          [players[1]?.id ?? fixtureId(1, 2)]: "manager",
        },
        archivedAt: null,
        timezone: TIMEZONE,
        visibility: "public",
        visibilityChangedBy: null,
        visibilityChangedAt: null,
      },
    ],
    // No device has registered in a fresh fixture state, which is the true starting point:
    // registration happens after a real sign-in on a real phone.
    deletedUserIds: [],
    pushTokens: [],
    ratings: [],
    ratingsRevealedAt: {},
    now: clock.now,
  };
}

/**
 * The richer world used by the running UI review, kept separate from the deterministic
 * single-squad fixture tests. It deliberately exercises the two states that otherwise stay
 * invisible in a fresh mock: a visible squad switcher and a full 7v7 generated formation.
 */
export function createReviewFixtureState(anchor: Date = new Date()): MockState {
  const state = createFixtureState(anchor);
  const clock = fixtureClock(anchor);
  const players = state.players;
  const DISCOVERY_AVATARS = ["akosua-mensah", "kwame-boateng", "maya-brooks"] as const;
  const discoveryPlayers: MockPlayerFixture[] = [
    ["Akosua Mensah", "akosuam", ["mid", "fwd"] as Position[], 17],
    ["Kwame Boateng", "kwameb", ["def"] as Position[], 22],
    ["Maya Brooks", "mayab", ["gk"] as Position[], 30],
  ].map(([displayName, snapHandle, positions, jerseyNo], index) => ({
    id: fixtureId(7, index + 1),
    // Discovery players are later joiners by construction — they exist to be found, not founded.
    isFoundingMember: false,
    ogBadgeRevealedAt: null,
    displayName: displayName as string,
    nickname: null,
    // A reviewer meets these three in search; a row of blank circles reads as missing data.
    avatarUrl: demoAvatarUrl(DISCOVERY_AVATARS[index] ?? "akosua-mensah"),
    snapHandle: snapHandle as string,
    positions: positions as Position[],
    jerseyNo: jerseyNo as number,
    rating: 80,
    isProvisional: true,
    matchesPlayed: 0,
    badge: "new",
    showRate: null,
    punctualityMinutes: null,
    matchNotificationsEnabled: true,
    matchCallsNotificationsEnabled: true,
    checkInNotificationsEnabled: true,
    squadReachNotificationsEnabled: true,
    resultsNotificationsEnabled: true,
    squadAdminNotificationsEnabled: true,
    appMode: "playing",
    allowCrossSquadRatings: false,
    visibility: "public",
    onboardingVersion: CURRENT_ONBOARDING_VERSION,
    history: [],
  }));
  players.push(...discoveryPlayers);
  /**
   * **Owner, 2026-09-15: squad matches had four a side.** Six extra review-only players give every
   * squad in a squad match six or seven people and its own keeper. Images are reused for now and
   * replaced before release.
   */
  const extraPlayers: MockPlayerFixture[] = ([
    // **Their own faces since 2026-09-22.** Each of these six used to borrow a base player's
    // photograph, so a squad match could show the same person on both sides of the pitch.
    ["Nate Okonkwo", "nateo", ["gk"], 13, "nate-okonkwo"],
    ["Luis Ortega", "luiso", ["def"], 15, "luis-ortega"],
    ["Kofi Asante", "kofia", ["mid"], 16, "kofi-asante"],
    ["Ben Carter", "benc", ["gk"], 12, "ben-carter"],
    ["Dev Patel", "devp", ["fwd"], 19, "dev-patel"],
    ["Sean Murphy", "seanm", ["def"], 20, "sean-murphy"],
    // **Depth, 2026-09-22.** Knollcrest had exactly seven and the other two squads six, so a
    // seven-a-side left them with nobody spare and an opponent could never be short.
    ["Femi Adeyemi", "femia", ["mid"], 23, "femi-adeyemi"],
    ["Hugo Marchetti", "hugom", ["fwd"], 24, "hugo-marchetti"],
    ["Dominic Shaw", "domshaw", ["def"], 25, "dominic-shaw"],
  ] as const).map(([displayName, snapHandle, positions, jerseyNo, avatar], index) => ({
    ...discoveryPlayers[0]!,
    id: fixtureId(8, index + 1),
    displayName,
    snapHandle,
    positions: [...positions] as Position[],
    jerseyNo,
    avatarUrl: demoAvatarUrl(avatar as DemoAvatar),
    rating: 78 + (index % 4) * 2,
    isProvisional: false,
    matchesPlayed: 6,
    badge: "always" as const,
  }));
  players.push(...extraPlayers);
  const byName = (name: string) => {
    const index = players.findIndex((player) => player.displayName === name);
    if (index < 0) throw new Error(`Missing demo player ${name}`);
    return index;
  };
  /** Who plays for whom in the demo's squad matches: each side has a keeper and six or seven people. */
  const SQUAD_SIDES: Record<string, readonly string[]> = {
    home: ["Marcus Hale", "Danny Okafor", "Theo Brandt", "Sam Whitaker", "Ellis Park", "Jonah Reyes", "Andre Boone"],
    "Knollcrest United": ["Caleb Nwosu", "Isaac Lindqvist", "Owen Delgado", "Tobias Meyer", "Nate Okonkwo", "Luis Ortega", "Gabe Vandermolen"],
    "Northgate Athletic": ["Riley Chen", "Miles Ferreira", "Kofi Asante", "Ben Carter", "Dev Patel", "Sean Murphy"],
    "Lakeshore FC": ["Miles Ferreira", "Gabe Vandermolen", "Dev Patel", "Sean Murphy", "Kofi Asante", "Ben Carter"],
  };
  /**
   * Squad members beyond the people the seeded matches field. A squad with exactly enough players
   * for one team has no bench, which is the thing the matchday work is about.
   */
  const SQUAD_DEPTH: Record<string, readonly string[]> = {
    "Knollcrest United": ["Femi Adeyemi"],
    "Northgate Athletic": ["Hugo Marchetti"],
    "Lakeshore FC": ["Dominic Shaw"],
  };
  /**
   * **The demo opens on a pitch with players on it — owner's call 2026-08-26.**
   *
   * The first version of this got the *match* wrong. `orderMatches` sorts by **status priority
   * before kickoff** — `locked` outranks `filling` — so the match the squad tab shows first is
   * not the soonest one, it is the first locked one. Giving the two filling matches lineups
   * therefore changed nothing about what anybody lands on, and `match-on` went on greeting every
   * visitor with an empty pitch and the words *"Lineup not ready"*.
   *
   * So `match-on` carries a full lineup now, because it is the card the demo actually opens on.
   *
   * **The automatic-versus-manual decision is still demonstrated**, on `one-more` — deliberately
   * left without a lineup. It is a filling match, so opening it offers *"Start a provisional
   * lineup"* with both routes, which is the same decision the old empty `match-on` existed to
   * show. It is now one tap away instead of being the first thing in the door.
   *
   * `friday-fill` keeps a **provisional** lineup: still filling, not locked, so the pitch shows
   * the squad and labels itself "Provisional". That is a real product state, and it means the
   * upcoming list is not uniformly empty either.
   */
  // 4. The in-squad ball still filling, with no lineup yet: where Automatic / Manual is demonstrated.
  const checkInMatch = makeMatch(clock, players, 0, "filling", 6, {
    unclaimedBall: true,
    guest: true,
  });
  // Ten minutes ahead puts the running demo inside the real -30/+duration check-in window while
  // still showing an honest pre-kickoff state. The mock API continues to enforce that window.
  checkInMatch.kickoffAt = new Date(anchor.getTime() + 10 * 60_000).toISOString();

  const completedMatch = makeMatch(clock, players, 4, "completed", 8, { generatedLineup: true });
  const completedKickoff = new Date(anchor.getTime() - 4 * HOUR);
  const completedPreparedAt = new Date(completedKickoff.getTime() - HOUR).toISOString();
  completedMatch.kickoffAt = completedKickoff.toISOString();
  completedMatch.lockedAt = completedPreparedAt;
  completedMatch.lineup.generatedAt = completedPreparedAt;
  completedMatch.lineup.updatedAt = completedPreparedAt;
  // Attendance, not merely RSVP intent. The viewer and five peers checked in, so the rating
  // screen has real candidates and the completed detail demonstrates post-match attendance.
  for (const [index, player] of completedMatch.players.entries()) {
    if (index >= 6) break;
    const late = index === 4;
    player.checkedInAt = new Date(completedKickoff.getTime() + (late ? 7 : -4) * 60_000).toISOString();
    player.attendance = late ? "late" : "present";
  }

  /**
   * **CV-154. The demo has been rated, so the received-ratings section has something to show.**
   *
   * `MIN_RATERS_TO_APPLY` is 3, so three raters is the fewest that reveals anything — and the
   * fewest is the right number here, because it also exercises the boundary rather than sailing
   * past it. They rate the viewer, not each other: this section is *your* ratings.
   *
   * **Deliberately on the completed match, not a settled one.** Reveal is a timestamp, not a
   * status (see `ratingsRevealedAt` on `MockState`), and `completed` is the status Recent renders
   * for 48 hours — so this is reachable by the same route a real person walks: Home → Recent →
   * open the match.
   */
  const viewerId = state.currentUserId;
  const raters = players.slice(1, 4);
  state.ratings.push(...raters.map((rater, index) => ({
    matchId: completedMatch.id,
    raterId: rater.id,
    rateeId: viewerId,
    stars: [4, 4.5, 5][index] ?? 4,
    overall: [80, 85, 90][index] ?? 80,
  })));
  state.ratingsRevealedAt[completedMatch.id] = new Date(completedKickoff.getTime() + 2 * HOUR).toISOString();

  /**
   * **Owner, 2026-09-15: four upcoming matches (five at most), each showing a different state, and a
   * squad match as the hero.** The review world had seven upcoming rows, three of them near-identical
   * in-squad balls. It now carries: the squad match you are playing (hero, check-in open), a challenge
   * waiting for your answer, a match against an off-app opponent, and one in-squad ball still filling -
   * plus one completed squad match and one completed in-squad match under Recent.
   */
  checkInMatch.kickoffAt = new Date(anchor.getTime() + 3 * DAY).toISOString();
  state.matches = [checkInMatch, completedMatch];
  // Mirrors the server's testing switch for the fictional review world only. Location is still
  // requested by the client and the response discloses that the radius was not verified.
  state.checkInGeofenceBypass = true;
  state.squads.push({
    id: fixtureId(6, 2),
    timezone: TIMEZONE,
    name: DEMO_SECOND_SQUAD_NAME,
    handle: "eastside-united",
    crest: DEMO_SECOND_SQUAD_CREST,
    createdBy: players[1]?.id ?? state.currentUserId,
    memberIds: players.slice(0, 6).map((player) => player.id),
    memberRoles: {
      [players[1]?.id ?? state.currentUserId]: "owner",
      [state.currentUserId]: "member",
    },
    archivedAt: null,
    visibility: "public",
    visibilityChangedBy: null,
    visibilityChangedAt: null,
  });
  const primarySquad = state.squads[0];
  // Review-only expansion: reuse existing accounts; the deterministic base stays unchanged.
  const opponents = [
    ["Knollcrest United", "knollcrest-united", byName("Caleb Nwosu")],
    ["Northgate Athletic", "northgate-athletic", byName("Riley Chen")],
    ["Lakeshore FC", "lakeshore-fc", byName("Miles Ferreira")],
  ] as const;
  for (const [index, [name, handle, ownerIndex]] of opponents.entries()) {
    const owner = players[ownerIndex];
    if (!owner) throw new Error("Demo opponent needs an existing owner");
    state.squads.push({
      id: fixtureId(6, index + 3), name, handle, timezone: TIMEZONE,
      // Owner, 2026-09-15: three seeded squads shared one crest. Each opponent now has its own.
      crest: OPPONENT_CRESTS[index] ?? DEMO_SECOND_SQUAD_CREST,
      createdBy: owner.id,
      memberIds: [...(SQUAD_SIDES[name] ?? []), ...(SQUAD_DEPTH[name] ?? [])]
        .map((person) => players[byName(person)]!.id),
      memberRoles: { [owner.id]: "owner" },
      archivedAt: null, visibility: "public",
      visibilityChangedBy: null, visibilityChangedAt: null,
    });
  }
  if (primarySquad) {
    const riverside = state.squads[2]!;
    const northgate = state.squads[3]!;
    const ref = (squad: MockSquad) => ({
      id: squad.id, name: squad.name, timezone: squad.timezone, crest: squad.crest,
    });
    const lakeshore = state.squads[4]!;
    const home = SQUAD_SIDES.home!.map(byName);
    const knollcrest = SQUAD_SIDES["Knollcrest United"]!.map(byName);
    const northgateSide = SQUAD_SIDES["Northgate Athletic"]!.map(byName);
    const lakeshoreSide = SQUAD_SIDES["Lakeshore FC"]!.map(byName);
    const pick = (indices: readonly number[]) => indices.map((index) => players[index]!);
    const settings = (homeMin: number, awayMin: number | null, homeSharesLineup: boolean, awaySharesLineup: boolean) => ({
      homeMinPlayers: homeMin, awayMinPlayers: awayMin, homeConfirmed: 0, awayConfirmed: 0,
      homeSharesLineup, awaySharesLineup, revision: 0,
    });
    /**
     * **Each side's lineup from its players' own preferences**: the keeper in goal, defenders at the
     * back. The old seed handed out gk/def/mid/fwd by row order, so an attacker stood in goal
     * (owner, 2026-09-15), and the completed match gave everyone `mid`, drawing one straight line.
     */
    const placeSide = (match: MatchDetail, squadId: string, team: "a" | "b") => {
      const rows = match.players.filter((row) => row.squadId === squadId && row.rsvp === "in");
      const assignments = assignLineupSide(rows.map((row) => {
        const profile = players.find((player) => player.id === row.userId);
        return { playerId: row.id, rating: profile?.rating ?? null, positions: profile?.positions ?? [] };
      }), team);
      const byRow = new Map(assignments.map((assignment) => [assignment.playerId, assignment]));
      match.players = match.players.map((row) => {
        const assignment = byRow.get(row.id);
        return assignment ? { ...row, team, lineupSlot: assignment.slot } : row;
      });
    };
    /** Row ids unique per match, and each row's persisted side. */
    const sided = (match: MatchDetail, homeSquadId: string, awaySquadId: string, homeCount: number) => {
      match.players = match.players.map((row, index) => ({
        ...row,
        id: `40000000-0000-4000-8000-${String(index + 101).padStart(12, "0")}`,
        squadId: index < homeCount ? homeSquadId : awaySquadId,
      }));
    };

    /**
     * **Nine confirmed, seven on the pitch — owner, 2026-09-22: "the match needs 7 a side and one
     * team has 9".** The hero carries two Riverside players beyond its seven places so the bench is
     * something you can see rather than a section with nothing in it. They are confirmed, exactly
     * like everybody else; the only thing they lack is a slot, which is all a bench has ever been.
     */
    // Both are base accounts, so they really are Riverside members — the fixture's own membership
    // check refused two players borrowed from other squads, which was right of it.
    const homeBench = ["Riley Chen", "Miles Ferreira"].map(byName);

    // 1. HERO: the squad match you are playing. Locked (Home ranks locked first), check-in open.
    const upcoming = makeMatch(clock, pick([...home, ...homeBench, ...knollcrest]), 6, "locked",
      home.length + homeBench.length + knollcrest.length);
    upcoming.slug = "review-squad-upcoming";
    upcoming.kickoffAt = new Date(anchor.getTime() + 10 * 60_000).toISOString();
    upcoming.awaySquad = ref(riverside);
    upcoming.opponentResponse = { status: "accepted", respondedAt: state.now.toISOString() };
    sided(upcoming, primarySquad.id, riverside.id, home.length + homeBench.length);
    upcoming.lockedAt = clock.lockedAt;
    upcoming.squadMatchSettings = settings(7, 7, true, false);
    upcoming.lineup = { ...upcoming.lineup, revision: 1, generated: true, generatedAt: clock.lockedAt, updatedAt: clock.lockedAt };
    placeSide(upcoming, primarySquad.id, "a");
    placeSide(upcoming, riverside.id, "b");
    /**
     * `placeSide` gives every confirmed player a slot, which is what the seed wanted before there
     * was a bench. Take the last two Riverside places back: the squad still has nine people in,
     * and the seven who start are the ones the generator would keep.
     */
    {
      const benched = new Set(upcoming.players
        .filter((row) => row.squadId === primarySquad.id)
        .slice(-homeBench.length)
        .map((row) => row.id));
      upcoming.players = upcoming.players.map((row) =>
        benched.has(row.id) ? { ...row, team: null, lineupSlot: null } : row);
    }
    // 2. A challenge waiting for your answer: Lakeshore FC has called you out.
    const incoming = makeMatch(clock, pick(lakeshoreSide), 7, "filling", lakeshoreSide.length);
    incoming.slug = "review-squad-incoming";
    incoming.kickoffAt = new Date(anchor.getTime() + DAY).toISOString();
    incoming.squad = ref(lakeshore);
    incoming.hostId = lakeshore.createdBy;
    incoming.awaySquad = ref(primarySquad);
    incoming.opponentResponse = { status: "pending", respondedAt: null };
    sided(incoming, lakeshore.id, primarySquad.id, lakeshoreSide.length);
    // Not yet accepted: your squad chooses its own number when it answers.
    incoming.squadMatchSettings = settings(6, null, true, true);

    // 3. Against a squad that is not on the app: still filling, with a provisional lineup.
    const offApp = makeMatch(clock, players, 5, "filling", 8,
      { provisionalLineup: true, teamMode: "auto", oneSideLineup: true });
    offApp.slug = "review-off-app-upcoming";
    offApp.kickoffAt = new Date(anchor.getTime() + 2 * DAY).toISOString();
    offApp.opponentName = "Eastside Rovers";

    // Recent: a completed squad match with real formations on both sides.
    const played = makeMatch(clock, pick([...home.slice(0, 6), ...northgateSide]), 8, "completed", 6 + northgateSide.length);
    played.slug = "review-squad-completed";
    played.kickoffAt = new Date(anchor.getTime() - 4 * HOUR).toISOString();
    played.lockedAt = new Date(anchor.getTime() - 5 * HOUR).toISOString();
    played.awaySquad = ref(northgate);
    played.opponentResponse = { status: "accepted", respondedAt: played.lockedAt };
    played.lineup = { ...played.lineup, revision: 1, generated: true,
      generatedAt: played.lockedAt, updatedAt: played.lockedAt, isStale: false };
    sided(played, primarySquad.id, northgate.id, 6);
    played.players = played.players.map((row) => ({
      ...row,
      checkedInAt: new Date(anchor.getTime() - 4 * HOUR + 5 * 60_000).toISOString(),
      attendance: "present" as const,
    }));
    placeSide(played, primarySquad.id, "a");
    placeSide(played, northgate.id, "b");
    // One opponent opts in, so the rating screen shows the opponent group and the privacy boundary.
    const consentingOpponent = players[byName("Riley Chen")];
    if (!consentingOpponent) throw new Error("Demo squad match needs an opponent rating candidate");
    consentingOpponent.allowCrossSquadRatings = true;

    /**
     * 4. **A neutral organiser's fixture, which nobody has answered yet.**
     *
     * The only demo state where the viewer's own squad is *asked* rather than asking, and the only
     * one that reaches the organiser invitation card at all. It is deliberately the hardest shape:
     *
     * - **`squadMatchSettings` is null.** A neutral sets no minimum for anybody (§2), so there is no
     *   number to mirror — the state in which a one-tap accept used to be offered and then refused
     *   by the server.
     * - **No player rows.** An organiser fixture is `draft` until both squads accept and `draft`
     *   refuses check-in, so nobody can be confirmed yet. A seeded roster here would show a state
     *   the product forbids.
     * - **The organiser is `hostId` and is on neither squad** — §4's "host who is not on the
     *   roster", which is the largest correctness risk in the feature and therefore the one the
     *   demo should carry rather than avoid.
     */
    const organiser = discoveryPlayers[0];
    if (!organiser) throw new Error("Demo organiser fixture needs a non-member to arrange it");
    const arranged = makeMatch(clock, players, 9, "draft", 6);
    arranged.slug = "review-organiser-fixture";
    arranged.kickoffAt = new Date(anchor.getTime() + 3 * DAY).toISOString();
    arranged.squad = ref(primarySquad);
    arranged.awaySquad = ref(lakeshore);
    arranged.organizerId = organiser.id;
    arranged.hostId = organiser.id;
    arranged.homeSquadResponse = { status: "pending", respondedAt: null };
    arranged.opponentResponse = { status: "pending", respondedAt: null };
    arranged.squadMatchSettings = null;
    arranged.players = [];
    arranged.counts = { confirmed: 0, guestsPending: 0, expectedTurnout: null, checkedIn: 0 };
    /**
     * **Roles and the lock number have to go with the roster, not merely beside it.**
     *
     * `makeMatch` seeds a claimed ball and cones from the player list, and clearing `players` alone
     * left the match screen crediting two people who are not on it — visible on the running demo as
     * "BALL · DANNY OKAFOR" above an empty squad. Nobody can claim a role in a fixture nobody has
     * been able to join.
     *
     * The threshold goes the same way. A neutral organiser sets no minimum (§2), and the server
     * stores `input.homeMinPlayers ?? 2` for exactly that reason, so a seeded 6 rendered as
     * "10 MORE TO LOCK" — a number nobody has chosen yet, on a fixture that cannot lock until both
     * squads answer.
     */
    arranged.roles = arranged.roles.map((row) => ({ ...row, claimedBy: null }));
    arranged.minPlayers = 2;

    state.matches.push(upcoming, incoming, offApp, played, arranged);
    // #235: two received ratings make the private count and one-more threshold visible in demo.
    for (const rater of played.players.filter((row) => row.userId && row.userId !== state.currentUserId).slice(0, 2)) {
      state.ratings.push({ matchId: played.id, raterId: rater.userId!, rateeId: state.currentUserId,
        overall: 80, stars: 4 });
    }

  }
  const pendingPlayer = discoveryPlayers[0];
  if (primarySquad && pendingPlayer) {
    state.squadInvitations.push({
      id: "invitation-review-pending",
      inviteeId: pendingPlayer.id,
      status: "pending",
      view: {
        id: "invitation-review-pending",
        squad: {
          id: primarySquad.id,
          name: primarySquad.name,
          handle: primarySquad.handle,
          crest: primarySquad.crest,
          memberCount: primarySquad.memberIds.length,
        },
        invitedByName: players.find((player) => player.id === state.currentUserId)?.displayName
          ?? "A squad member",
        createdAt: state.now.toISOString(),
      },
    });
  }
  state.competitions = reviewCompetitions(state.squads, state.currentUserId, anchor);
  return state;
}
