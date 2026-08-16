import type {
  MatchDetail,
  MatchPlayer,
  MatchRole,
  PlayerSummary,
  Venue,
} from "../contract";
import type { MatchOutcome } from "../reliability";

export type MockPlayerFixture = PlayerSummary & {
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

export type MockState = {
  currentUserId: string;
  players: MockPlayerFixture[];
  matches: MatchDetail[];
  pushTokens: MockPushToken[];
  now: Date;
};

const playerIds = Array.from(
  { length: 14 },
  (_, index) => `10000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
);

const matchIds = Array.from(
  { length: 4 },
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

// 20:00Z is 4:00 PM in America/Detroit. Kickoffs must read as a plausible local
// evening, not noon.
const baseKickoff = new Date("2026-08-15T20:00:00.000Z");

function fixtureId(group: number, item: number): string {
  return `${group}0000000-0000-4000-8000-${String(item).padStart(12, "0")}`;
}

function history(showPattern: boolean[]): MatchOutcome[] {
  return showPattern.map((showed, index) => {
    const kickoffAt = new Date(baseKickoff.getTime() - (index + 1) * 7 * 24 * 60 * 60 * 1_000);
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

function makePlayers(): MockPlayerFixture[] {
  return playerSpecs.map(([displayName, snapHandle, positions, jerseyNo, badge, pattern], index) => ({
    id: playerIds[index] ?? fixtureId(1, index + 1),
    displayName,
    avatarUrl: null,
    snapHandle,
    positions: [...positions],
    jerseyNo,
    rating: index < 12 ? 76 + (index % 8) * 2 : 80,
    isProvisional: pattern.length < 5,
    matchesPlayed: pattern.length,
    badge,
    showRate: pattern.length === 0 ? null : badge === "flaky" ? 0.62 : badge === "usually" ? 0.78 : 0.94,
    punctualityMinutes: pattern.length === 0 ? null : index % 3 === 0 ? 9 : -4,
    history: history([...pattern]),
  }));
}

function rosterPlayer(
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
    rsvpAt: "2026-08-12T12:00:00.000Z",
    source: "app",
    isVerified: true,
    checkedInAt: null,
    attendance: "unknown",
    team: null,
    badge: player.badge,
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
  players: MockPlayerFixture[],
  index: number,
  status: MatchDetail["status"],
  confirmed: number,
  options: { unclaimedBall?: boolean; guest?: boolean; minPlayers?: number } = {},
): MatchDetail {
  const minPlayers = options.minPlayers ?? 10;
  const roster = Array.from({ length: confirmed }, (_, playerIndex) =>
    rosterPlayer(players, playerIndex, playerIndex === confirmed - 1 && index === 1 ? "conditional" : "in"),
  );

  if (options.guest) {
    roster.push({
      id: "50000000-0000-4000-8000-000000000001",
      userId: null,
      displayName: "Trevor Bosch",
      avatarUrl: null,
      rsvp: "in",
      rsvpAt: "2026-08-12T13:00:00.000Z",
      source: "web_guest",
      isVerified: false,
      checkedInAt: null,
      attendance: "unknown",
      team: null,
      badge: "new",
    });
  }

  return {
    id: matchIds[index] ?? fixtureId(2, index + 1),
    slug: ["friday-fill", "one-more", "match-on", "need-two"][index] ?? `match-${index}`,
    status,
    hostId: players[0]?.id ?? fixtureId(1, 1),
    venue: fixtureVenue(index),
    kickoffAt: new Date(baseKickoff.getTime() + index * 24 * 60 * 60 * 1_000).toISOString(),
    durationMin: 90,
    minPlayers,
    maxPlayers: 14,
    lockedAt: status === "locked" ? "2026-08-12T14:00:00.000Z" : null,
    teamMode: "none",
    notes: index === 0 ? "Bring water. Meet by the south goal." : null,
    counts: { confirmed: 0, guestsPending: 0, expectedTurnout: null, checkedIn: 0 },
    players: roster,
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
    },
  };
}

export function createFixtureState(): MockState {
  const players = makePlayers();
  return {
    currentUserId: players[0]?.id ?? fixtureId(1, 1),
    players,
    matches: [
      makeMatch(players, 0, "filling", 6, { unclaimedBall: true, guest: true }),
      makeMatch(players, 1, "filling", 9),
      makeMatch(players, 2, "locked", 10),
      makeMatch(players, 3, "at_risk", 8),
    ],
    // No device has registered in a fresh fixture state, which is the true starting point:
    // registration happens after a real sign-in on a real phone.
    pushTokens: [],
    now: new Date("2026-08-12T15:00:00.000Z"),
  };
}
