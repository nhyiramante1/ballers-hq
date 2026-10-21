import type { LineupAssignment, MatchDetail } from "../contract";
import { lineupRosterIsStale } from "../lineup";
import { countsAsConfirmed, type ConfirmablePlayer } from "../match-rules";

export type LineupViewMode = "both" | "ours";
export type SideLineupSource = "generated" | "manual";

export const MIN_SQUAD_THRESHOLD = 2;
export const MAX_SQUAD_THRESHOLD = 30;

export function isSquadThreshold(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) &&
    value >= MIN_SQUAD_THRESHOLD && value <= MAX_SQUAD_THRESHOLD;
}

export type SquadThresholdFacts = {
  homeSquadId: string;
  awaySquadId: string;
  accepted: boolean;
  minPlayers: number;
  homeMinPlayers: number | null;
  awayMinPlayers: number | null;
};

/** Legacy totals are never reinterpreted as a guessed pair of side thresholds. */
export function squadThresholdsSatisfied(
  facts: SquadThresholdFacts,
  players: readonly (ConfirmablePlayer & { squadId?: string | null })[],
): boolean {
  if (!facts.accepted) return false;
  const confirmed = players.filter(countsAsConfirmed);
  const homeCount = confirmed.filter(player => player.squadId === facts.homeSquadId).length;
  const awayCount = confirmed.filter(player => player.squadId === facts.awaySquadId).length;
  if (facts.homeMinPlayers === null && facts.awayMinPlayers === null) {
    return confirmed.length >= facts.minPlayers && homeCount > 0 && awayCount > 0;
  }
  // Partially populated or corrupt settings fail closed; never use the compatibility total.
  return isSquadThreshold(facts.homeMinPlayers) && isSquadThreshold(facts.awayMinPlayers) &&
    homeCount >= facts.homeMinPlayers && awayCount >= facts.awayMinPlayers;
}

export function squadCreationFitsCapacity(homeMinPlayers: number, maxPlayers: number | null): boolean {
  return isSquadThreshold(homeMinPlayers) &&
    (maxPlayers === null || homeMinPlayers + MIN_SQUAD_THRESHOLD <= maxPlayers);
}

export function squadAcceptanceFitsCapacity(
  homeMinPlayers: number,
  awayMinPlayers: number,
  maxPlayers: number | null,
): boolean {
  return isSquadThreshold(homeMinPlayers) && isSquadThreshold(awayMinPlayers) &&
    (maxPlayers === null || homeMinPlayers + awayMinPlayers <= maxPlayers);
}

export type LineupContextResult =
  | { ok: true; viewerSquadId: string | null; selectionNeeded: boolean }
  | { ok: false; reason: "forbidden" | "selection_required" };

/** Read context is not roster commitment, controller authority, or a saved preference. */
export function resolveSquadLineupContext(args: {
  homeSquadId: string;
  awaySquadId: string;
  rosterSquadId: string | null;
  activeMemberSquadIds: readonly string[];
  controlledSquadIds: readonly string[];
  requestedSquadId?: string;
  operation: "read" | "write" | "preference";
  publicViewer?: boolean;
}): LineupContextResult {
  const participating = (id: string | null): id is string =>
    id === args.homeSquadId || id === args.awaySquadId;
  if (args.publicViewer) {
    return args.requestedSquadId !== undefined || args.operation !== "read"
      ? { ok: false, reason: "forbidden" }
      : { ok: true, viewerSquadId: null, selectionNeeded: false };
  }
  const allowed = (id: string): boolean => args.operation === "write"
    ? args.controlledSquadIds.includes(id)
    : id === args.rosterSquadId || args.activeMemberSquadIds.includes(id) ||
      args.controlledSquadIds.includes(id);
  if (args.requestedSquadId !== undefined) {
    return participating(args.requestedSquadId) && allowed(args.requestedSquadId)
      ? { ok: true, viewerSquadId: args.requestedSquadId, selectionNeeded: false }
      : { ok: false, reason: "forbidden" };
  }
  // Explicit choice precedes roster inference, but roster inference never grants a write.
  if (args.operation !== "write" && participating(args.rosterSquadId)) {
    return { ok: true, viewerSquadId: args.rosterSquadId, selectionNeeded: false };
  }
  const sides = [args.homeSquadId, args.awaySquadId].filter(allowed);
  if (sides.length === 1) {
    return { ok: true, viewerSquadId: sides[0] ?? null, selectionNeeded: false };
  }
  if (args.operation !== "read") {
    return { ok: false, reason: sides.length === 0 ? "forbidden" : "selection_required" };
  }
  // Old detail/feed readers receive a valid neutral projection, not an ambiguity exception.
  return { ok: true, viewerSquadId: null, selectionNeeded: sides.length > 1 };
}

export function resolveSquadLineupView(args: {
  homeSquadId: string;
  awaySquadId: string;
  viewerSquadId: string | null;
  homeShares: boolean;
  awayShares: boolean;
  accountMode?: LineupViewMode;
  overrideMode?: LineupViewMode | null;
}): { mode: LineupViewMode; visibleHome: boolean; visibleAway: boolean } {
  const isHome = args.viewerSquadId === args.homeSquadId;
  const isAway = args.viewerSquadId === args.awaySquadId;
  const ownContext = isHome || isAway;
  const oppositeShares = isHome ? args.awayShares : args.homeShares;
  const requested = args.overrideMode ?? args.accountMode ?? "both";
  const mode = ownContext && (!oppositeShares || requested === "ours") ? "ours" : "both";
  return {
    mode,
    visibleHome: isHome || (args.homeShares && (!isAway || mode === "both")),
    visibleAway: isAway || (args.awayShares && (!isHome || mode === "both")),
  };
}

/** Redact legacy assignment fields, not roster identities/counts; classify by persisted side. */
export function projectSquadLineupPlayers<T extends {
  squadId?: string | null;
  team: "a" | "b" | null;
  lineupSlot: unknown;
}>(players: readonly T[], args: {
  homeSquadId: string;
  awaySquadId: string;
  visibleHome: boolean;
  visibleAway: boolean;
}): Array<Omit<T, "team" | "lineupSlot"> & { team: T["team"] | null; lineupSlot: T["lineupSlot"] | null }> {
  return players.map(player => {
    const visible = player.squadId === args.homeSquadId ? args.visibleHome
      : player.squadId === args.awaySquadId ? args.visibleAway : false;
    return visible ? { ...player } : { ...player, team: null, lineupSlot: null };
  });
}

/** Automatic refresh replaces generated sides, preserves manual sides, and leaves unstarted sides empty. */
export function mergeAutomaticSquadAssignments(args: {
  canonical: readonly LineupAssignment[];
  generated: readonly LineupAssignment[];
  eligibleTeams: ReadonlyMap<string, "a" | "b">;
  homeSource: SideLineupSource | null;
  awaySource: SideLineupSource | null;
}): LineupAssignment[] {
  const result: LineupAssignment[] = [];
  for (const team of ["a", "b"] as const) {
    const lineupSource = team === "a" ? args.homeSource : args.awaySource;
    const source = lineupSource === "manual" ? args.canonical
      : lineupSource === "generated" ? args.generated : [];
    result.push(...source.filter(row => row.team === team && args.eligibleTeams.get(row.playerId) === team)
      .map(row => ({ ...row, slot: { ...row.slot } })));
  }
  return result.sort((left, right) => left.playerId.localeCompare(right.playerId));
}

/** One outbound boundary used by detail, feeds, slug and every mutation return.
 * Never write this projection back to the canonical match/roster. */
export function projectSquadMatchDetail(detail: MatchDetail, args: {
  context: { viewerSquadId: string | null; selectionNeeded: boolean };
  homeSource: SideLineupSource | null;
  awaySource: SideLineupSource | null;
  accountMode?: LineupViewMode;
  awaySquadId?: string;
  overrideMode?: LineupViewMode | null;
  awayAvailable?: boolean;
}): MatchDetail {
  const awaySquadId = detail.awaySquad?.id ?? args.awaySquadId;
  if (!awaySquadId) return detail;
  const settings = detail.squadMatchSettings;
  const view = resolveSquadLineupView({
    homeSquadId: detail.squad.id,
    awaySquadId,
    viewerSquadId: args.context.viewerSquadId,
    homeShares: settings?.homeSharesLineup ?? true,
    awayShares: settings?.awaySharesLineup ?? true,
    ...(settings && args.accountMode ? { accountMode: args.accountMode } : {}),
    ...(settings ? { overrideMode: args.overrideMode } : {}),
  });
  if (args.awayAvailable === false) view.visibleAway = false;
  const players = (settings || args.awayAvailable === false ? projectSquadLineupPlayers(detail.players, {
    homeSquadId: detail.squad.id,
    awaySquadId,
    ...view,
  }) : detail.players).map(player => player.team === null && player.lineupSlot === null && (settings || args.awayAvailable === false) && (
    (player.squadId === detail.squad.id && !view.visibleHome) ||
    (player.squadId === awaySquadId && !view.visibleAway) ||
    (player.squadId !== detail.squad.id && player.squadId !== awaySquadId)
  ) ? { ...player, preferredPositions: [], rating: null } : player);
  const visible = detail.players.filter(player =>
    (player.squadId === detail.squad.id && view.visibleHome) ||
    (player.squadId === awaySquadId && view.visibleAway));
  const homeSource = view.visibleHome ? args.homeSource : null;
  const awaySource = view.visibleAway ? args.awaySource : null;
  const visibleSources = [homeSource, awaySource].filter(source => source !== null);
  const organizerTeamSheets = detail.viewer.isOrganizer && settings
    ? {
        home: settings.homeSharesLineup
          ? players.filter(player => player.squadId === detail.squad.id).map(player => ({
              displayName: player.displayName,
              jerseyNo: player.jerseyNo ?? null,
              team: player.team,
              lineupSlot: player.lineupSlot,
            })).sort((left, right) => left.displayName.localeCompare(right.displayName))
          : null,
        away: settings.awaySharesLineup
          ? players.filter(player => player.squadId === awaySquadId).map(player => ({
              displayName: player.displayName,
              jerseyNo: player.jerseyNo ?? null,
              team: player.team,
              lineupSlot: player.lineupSlot,
            })).sort((left, right) => left.displayName.localeCompare(right.displayName))
          : null,
      }
    : null;
  const colours = { ...detail.lineup.teamColours };
  if (!view.visibleHome) colours.a = view.visibleAway && colours.b === "green" ? "white" : "green";
  if (!view.visibleAway) colours.b = colours.a === "white" ? "green" : "white";
  return {
    ...detail,
    // A neutral organiser never receives roster rows. Shared sheets use the deliberately small
    // projection above, which has no account id, RSVP, check-in, attendance, badge, or rating.
    players: detail.viewer.isOrganizer ? [] : players,
      dayRanking: detail.viewer.isOrganizer ? null : detail.dayRanking == null ? detail.dayRanking : detail.dayRanking.filter(row =>
        !(settings || args.awayAvailable === false) || visible.some(player => player.id === row.matchPlayerId)),
    recapRatings: detail.viewer.isOrganizer ? [] : detail.recapRatings?.filter(rating =>
      !(settings || args.awayAvailable === false) || visible.some(player => player.id === rating.playerId)),
    organizerTeamSheets,
    viewer: {
      ...detail.viewer,
      viewerSquadId: args.context.viewerSquadId,
      sideSelectionNeeded: args.context.selectionNeeded,
      lineupView: settings ? view : null,
      lineupPreferenceRevision: settings ? detail.lineup.preference?.revision ?? 0 : null,
    },
    lineup: {
      ...detail.lineup,
      view,
      sideSources: settings ? { home: homeSource, away: awaySource } : null,
      ...(settings ? {
        generated: visibleSources.length > 0 && visibleSources.every(source => source === "generated"),
        isStale: detail.lineup.generatedAt !== null && lineupRosterIsStale(
          visible.filter(countsAsConfirmed).map(player => player.id),
          visible.filter(player => player.team !== null && player.lineupSlot !== null).map(player => player.id),
        ),
        teamColours: colours,
      } : {}),
    },
  };
}
