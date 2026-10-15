import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { matchPlayers, matches } from "@campus-ball/db";
import { showRate, type MatchOutcome } from "@campus-ball/shared/reliability";
import { rsvpCountsAsConfirmed } from "@campus-ball/shared/match-rules";
import type { Rsvp } from "@campus-ball/shared";
import { excludeDemoMatches } from "../demo-match/config";
import { recordEvent, type DbLike } from "./repository";
import { matchEndsAt } from "./state";

export type HostCandidate = {
  userId: string | null;
  rsvp: Rsvp;
  isVerified: boolean;
  rsvpAt: Date;
  checkedInAt?: Date | null;
};

export function eligibleHostCandidates(
  candidates: readonly HostCandidate[],
  currentHostId: string,
  confirmedOnly: boolean,
  checkedInOnly: boolean,
): HostCandidate[] {
  return candidates.filter((candidate) =>
    candidate.userId !== null &&
    candidate.userId !== currentHostId &&
    candidate.isVerified &&
    (!confirmedOnly || rsvpCountsAsConfirmed(candidate.rsvp)) &&
    (!checkedInOnly ||
      (candidate.checkedInAt !== null && candidate.checkedInAt !== undefined)));
}

export function chooseHostCandidate(
  candidates: readonly HostCandidate[],
  reliabilityByUser: ReadonlyMap<string, number>,
): string | null {
  const ordered = [...candidates].sort((left, right) => {
    const leftId = left.userId;
    const rightId = right.userId;
    if (!leftId || !rightId) return leftId ? -1 : rightId ? 1 : 0;
    const rateDifference = (reliabilityByUser.get(rightId) ?? 0.8) -
      (reliabilityByUser.get(leftId) ?? 0.8);
    if (rateDifference !== 0) return rateDifference;
    const rsvpDifference = left.rsvpAt.getTime() - right.rsvpAt.getTime();
    return rsvpDifference !== 0 ? rsvpDifference : leftId.localeCompare(rightId);
  });
  return ordered[0]?.userId ?? null;
}

export function chooseTransferTarget(
  candidates: readonly HostCandidate[],
  reliabilityByUser: ReadonlyMap<string, number>,
  nomineeId: string | null,
): string | null {
  const explicit = nomineeId
    ? candidates.find((candidate) => candidate.userId === nomineeId)?.userId ?? null
    : null;
  return explicit ?? chooseHostCandidate(candidates, reliabilityByUser);
}

export function shouldTransferAtAttendanceClose(args: {
  wasMarked: boolean;
  wasEverConfirmed: boolean;
  isCurrentlyConfirmed: boolean;
  checkedIn: boolean;
}): boolean {
  if (args.checkedIn) return false;
  return args.wasMarked || args.isCurrentlyConfirmed || !args.wasEverConfirmed;
}

async function reliabilityByUser(
  tx: DbLike,
  userIds: string[],
  now: Date,
): Promise<Map<string, number>> {
  const result = new Map<string, MatchOutcome[]>();
  if (userIds.length === 0) return new Map();
  const rows = await tx.select({
    userId: matchPlayers.userId,
    attendance: matchPlayers.attendance,
    checkedInAt: matchPlayers.checkedInAt,
    kickoffAt: matches.kickoffAt,
    durationMin: matches.durationMin,
    endedAt: matches.endedAt,
    hostId: matches.hostId,
  }).from(matchPlayers).innerJoin(matches, eq(matches.id, matchPlayers.matchId)).where(and(
    inArray(matchPlayers.userId, userIds),
    ne(matchPlayers.attendance, "unknown"),
  )).orderBy(desc(matches.kickoffAt));
  for (const row of excludeDemoMatches(rows)) {
    if (!row.userId || row.attendance === "unknown" ||
        matchEndsAt(row) > now) continue;
    const history = result.get(row.userId) ?? [];
    history.push({
      kickoffAt: row.kickoffAt,
      attendance: row.attendance,
      checkedInAt: row.checkedInAt,
    });
    result.set(row.userId, history);
  }
  return new Map(userIds.map((userId) => [userId, showRate(result.get(userId) ?? [])]));
}

export async function transferHostLocked(tx: DbLike, args: {
  matchId: string;
  currentHostId: string;
  /** Present for a dedicated transfer initiated on the current host's behalf. */
  actorUserId?: string;
  candidates: readonly HostCandidate[];
  nomineeId: string | null;
  confirmedOnly: boolean;
  checkedInOnly: boolean;
  /** `squad_leave` added by CB-28: the same transfer, triggered by leaving rather than dropping out. */
  trigger: "rsvp_out" | "no_show" | "squad_leave";
  now: Date;
}): Promise<string | null> {
  const eligible = eligibleHostCandidates(
    args.candidates,
    args.currentHostId,
    args.confirmedOnly,
    args.checkedInOnly,
  );
  const userIds = eligible.flatMap((candidate) => candidate.userId ? [candidate.userId] : []);
  const reliability = await reliabilityByUser(tx, userIds, args.now);
  // A nominee invalidated by a concurrent RSVP never blocks the host's drop. Fall back
  // to the same deterministic automatic choice used when no nominee was supplied.
  const nextHostId = chooseTransferTarget(eligible, reliability, args.nomineeId);
  if (!nextHostId) return null;
  const updated = await tx.update(matches).set({ hostId: nextHostId, updatedAt: args.now }).where(and(
    eq(matches.id, args.matchId),
    eq(matches.hostId, args.currentHostId),
  )).returning({ hostId: matches.hostId });
  if (updated.length === 0) return null;
  await recordEvent(tx, {
    kind: "match.host_transferred",
    matchId: args.matchId,
    userId: nextHostId,
    payload: {
      fromHostId: args.currentHostId, toHostId: nextHostId, trigger: args.trigger,
      ...(args.actorUserId ? { actorUserId: args.actorUserId } : {}),
    },
  });
  return nextHostId;
}
