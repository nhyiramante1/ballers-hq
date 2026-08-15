import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";
import {
  getDb,
  matchPlayers,
  matches,
  profiles,
  users,
  type Db,
} from "@campus-ball/db";
import type { PlayerSummary } from "@campus-ball/shared";
import { displayRating } from "@campus-ball/shared/rating";
import {
  punctualityMinutes,
  reliabilityBadge,
  showRate,
  type MatchOutcome,
} from "@campus-ball/shared/reliability";
import { DEMO_HOST_ID, excludeDemoMatches, isDemoHost } from "../demo-match/config";
import { ApiError } from "../errors";

export type PlayerProfileView = {
  userId: string | null;
  userName: string | null;
  userImage: string | null;
  profile: typeof profiles.$inferSelect | null;
};

export type PlayerHistoryRow = {
  userId: string | null;
  attendance: typeof matchPlayers.$inferSelect.attendance;
  checkedInAt: Date | null;
  kickoffAt: Date;
  durationMin: number;
  hostId: string;
};

function historyFor(
  userId: string,
  histories: ReadonlyMap<string, MatchOutcome[]>,
): MatchOutcome[] {
  return histories.get(userId) ?? [];
}

export function toPlayerSummary(
  view: PlayerProfileView,
  histories: ReadonlyMap<string, MatchOutcome[]>,
): PlayerSummary | null {
  const userId = view.userId;
  if (!userId) return null;
  const history = historyFor(userId, histories);
  const rate = history.length === 0 ? null : showRate(history);
  const matchesPlayed = Math.max(view.profile?.matchesPlayed ?? 0, history.length);

  return {
    id: userId,
    displayName: view.profile?.displayName ?? view.userName ?? "Player",
    avatarUrl: view.userImage,
    snapHandle: view.profile?.snapHandle ?? null,
    positions: view.profile?.positions ?? [],
    jerseyNo: view.profile?.jerseyNo ?? null,
    rating: view.profile ? displayRating(view.profile.rating) : null,
    isProvisional: matchesPlayed < 5,
    matchesPlayed,
    badge: reliabilityBadge(rate ?? 0.8, matchesPlayed),
    showRate: rate,
    punctualityMinutes: punctualityMinutes(history),
  };
}

export function toPlayerSummaries(
  views: readonly PlayerProfileView[],
  histories: ReadonlyMap<string, MatchOutcome[]>,
): PlayerSummary[] {
  return views.flatMap((view) => {
    if (isDemoHost(view.userId)) return [];
    const summary = toPlayerSummary(view, histories);
    return summary ? [summary] : [];
  });
}

export function historiesFromRows(
  rows: readonly PlayerHistoryRow[],
  now: Date,
): Map<string, MatchOutcome[]> {
  const result = new Map<string, MatchOutcome[]>();

  for (const row of excludeDemoMatches(rows)) {
    if (!row.userId || row.attendance === "unknown") continue;
    if (row.kickoffAt.getTime() + row.durationMin * 60_000 > now.getTime()) continue;
    const history = result.get(row.userId) ?? [];
    history.push({
      kickoffAt: row.kickoffAt,
      attendance: row.attendance,
      checkedInAt: row.checkedInAt,
    });
    result.set(row.userId, history);
  }

  return result;
}

export function assertVisiblePlayerId(playerId: string): void {
  if (isDemoHost(playerId)) throw new ApiError("not_found", "Player not found");
}

export async function loadHistories(
  db: Db,
  userIds: string[],
  now: Date,
): Promise<Map<string, MatchOutcome[]>> {
  if (userIds.length === 0) return new Map();

  const rows = await db
    .select({
      userId: matchPlayers.userId,
      attendance: matchPlayers.attendance,
      checkedInAt: matchPlayers.checkedInAt,
      kickoffAt: matches.kickoffAt,
      durationMin: matches.durationMin,
      hostId: matches.hostId,
    })
    .from(matchPlayers)
    .innerJoin(matches, eq(matches.id, matchPlayers.matchId))
    .where(
      and(
        inArray(matchPlayers.userId, userIds),
        ne(matchPlayers.attendance, "unknown"),
      ),
    )
    .orderBy(desc(matches.kickoffAt));

  return historiesFromRows(rows, now);
}

export type PlayerService = {
  get(playerId: string): Promise<PlayerSummary>;
  list(): Promise<PlayerSummary[]>;
};

export function createPlayerService(db: Db = getDb()): PlayerService {
  return {
    async get(playerId) {
      assertVisiblePlayerId(playerId);
      const [view] = await db
        .select({
          userId: users.id,
          userName: users.name,
          userImage: users.image,
          profile: profiles,
        })
        .from(users)
        .leftJoin(profiles, eq(profiles.userId, users.id))
        .where(eq(users.id, playerId));
      if (!view) throw new ApiError("not_found", "Player not found");

      const histories = await loadHistories(db, [playerId], new Date());
      const summary = toPlayerSummary(view, histories);
      if (!summary) throw new ApiError("not_found", "Player not found");
      return summary;
    },

    async list() {
      // The owner defined "squad" as every registered profile on 2026-08-14. There is
      // no separate membership table; an inner join makes that definition explicit and
      // keeps the synthetic demo account out of the human squad.
      const views = await db
        .select({
          userId: users.id,
          userName: users.name,
          userImage: users.image,
          profile: profiles,
        })
        .from(users)
        .innerJoin(profiles, eq(profiles.userId, users.id))
        .where(ne(users.id, DEMO_HOST_ID))
        .orderBy(asc(profiles.displayName));
      const userIds = views.map((view) => view.userId);
      const histories = await loadHistories(db, userIds, new Date());
      return toPlayerSummaries(views, histories);
    },
  };
}
