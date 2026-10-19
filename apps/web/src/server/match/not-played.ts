import { hiddenHistoryState } from "./history-visibility";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { events, matches, matchPlayers, profiles, ratingHistory, type Db } from "@campus-ball/db";
import { computePlayerRating } from "@campus-ball/shared/rating";
import { z } from "zod";
import { ApiError } from "../errors";
import { loadMatchForUpdate, recordEvent, type DbLike } from "./repository";
import { loadSquadMatchAuthority } from "./authority";
import { deriveStatus } from "./state";
import { orderByMatchEnd } from "../rating/service";
import { adjudicateNoShows } from "./attendance";
import { attendanceClosesAt } from "./attendance-window";
import { revealAfterAttendanceRepair } from "../rating/service";
import { notPlayedState, NOT_PLAYED_UNDO_MS } from "./not-played-state";
export { NOT_PLAYED_UNDO_MS } from "./not-played-state";

const date = z.coerce.date().nullable();
const snapshotSchema = z.object({
  endedAt: date, ratingsRevealedAt: date,
  resultOutcome: z.enum(["home_win", "draw", "away_win"]).nullable(),
  resultForfeitedSide: z.enum(["home", "away", "both"]).nullable(),
  resultHomeScore: z.number().nullable(), resultAwayScore: z.number().nullable(),
  resultReportedAt: date, resultChallengeClosesAt: date, resultDisputedAt: date,
  resultReportedBy: z.string().nullable(),
  resultDisputedBySquadId: z.string().nullable(), resultRevision: z.number(),
  tiebreakWinnerSquadId: z.string().nullable(),
  players: z.array(z.object({ id: z.string(), attendance: z.enum(["unknown", "present", "late", "no_show"]), checkedInAt: date })),
});

/** Keep historical materializations for undo, but exclude this match from the current engine window. */
async function refreshRatings(tx: DbLike, matchId: string, now: Date) {
  const affected = await tx.select({ userId: ratingHistory.userId }).from(ratingHistory)
    .where(eq(ratingHistory.matchId, matchId));
  const ids = [...new Set(affected.map(row => row.userId))].sort();
  if (!ids.length) return;
  await tx.select({ id: profiles.userId }).from(profiles).where(inArray(profiles.userId, ids))
    .orderBy(asc(profiles.userId)).for("update");
  for (const userId of ids) {
    const history = await tx.select({ matchId: ratingHistory.matchId, score: ratingHistory.matchScore,
      raterCount: ratingHistory.raterCount, kickoffAt: matches.kickoffAt,
      durationMin: matches.durationMin, endedAt: matches.endedAt }).from(ratingHistory)
      .innerJoin(matches, eq(matches.id, ratingHistory.matchId))
      .where(and(eq(ratingHistory.userId, userId), isNull(matches.cancelledAt)));
    await tx.update(profiles).set({ rating: computePlayerRating(orderByMatchEnd(history)), updatedAt: now })
      .where(eq(profiles.userId, userId));
  }
}

export async function setMatchNotPlayed(db: Db, args: { matchId: string; actorId: string; undo?: boolean; now?: Date }) {
  await db.transaction(async tx => {
    const loaded = await loadMatchForUpdate(tx, args.matchId);
    const match = loaded.match!;
    const now = args.now ?? new Date();
    const authority = await loadSquadMatchAuthority(tx, match, args.actorId, now);
    if (!authority.canManageMatch) throw new ApiError("forbidden", "Only a match controller can change whether this match happened");
    const prior = await notPlayedState(tx, match);
    if (args.undo) {
      if (await hiddenHistoryState(tx, match.id)) throw new ApiError('rsvp_closed', 'This match has been removed from history');
      if (!prior) {
        const [undone] = await tx.select({ id: events.id }).from(events).where(and(
          eq(events.matchId, match.id), eq(events.kind, "match.not_played_undone"),
        )).limit(1);
        if (!match.cancelledAt && undone) return; // retry can resume overdue post-commit work
        throw new ApiError("rsvp_closed", "This match is not marked as not played");
      }
      if (now.getTime() >= prior.createdAt.getTime() + NOT_PLAYED_UNDO_MS) {
        throw new ApiError("rsvp_closed", "The 72-hour undo window has closed");
      }
      const { players, ...snapshot } = snapshotSchema.parse(prior.payload);
      await tx.update(matches).set({ ...snapshot, cancelledAt: null, status: "completed", updatedAt: now })
        .where(eq(matches.id, match.id));
      for (const player of players) {
        await tx.update(matchPlayers).set({ attendance: player.attendance, checkedInAt: player.checkedInAt, updatedAt: now })
          .where(and(eq(matchPlayers.matchId, match.id), eq(matchPlayers.id, player.id)));
      }
      const restored = await loadMatchForUpdate(tx, match.id);
      await tx.update(matches).set({ status: deriveStatus(restored.facts, restored.players, restored.roles, now) })
        .where(eq(matches.id, match.id));
      await recordEvent(tx, { kind: "match.not_played_undone", matchId: match.id, userId: args.actorId,
        payload: { markedAt: prior.createdAt.toISOString() } });
    } else {
      if (prior) return;
      if (match.cancelledAt || match.status === "draft" || now < match.kickoffAt) {
        throw new ApiError("rsvp_closed", "Only a published match after kickoff can be marked not played");
      }
      const players = await tx.select({ id: matchPlayers.id, attendance: matchPlayers.attendance,
        checkedInAt: matchPlayers.checkedInAt }).from(matchPlayers).where(eq(matchPlayers.matchId, match.id));
      const snapshot = { endedAt: match.endedAt, ratingsRevealedAt: match.ratingsRevealedAt,
        resultOutcome: match.resultOutcome, resultForfeitedSide: match.resultForfeitedSide,
        resultHomeScore: match.resultHomeScore, resultAwayScore: match.resultAwayScore,
        resultReportedAt: match.resultReportedAt, resultChallengeClosesAt: match.resultChallengeClosesAt,
        resultReportedBy: match.resultReportedBy,
        resultDisputedAt: match.resultDisputedAt, resultDisputedBySquadId: match.resultDisputedBySquadId,
        resultRevision: match.resultRevision, tiebreakWinnerSquadId: match.tiebreakWinnerSquadId, players };
      await tx.update(matches).set({ cancelledAt: now, status: "cancelled", ratingsRevealedAt: null,
        resultOutcome: null, resultForfeitedSide: null, resultHomeScore: null, resultAwayScore: null,
        resultReportedAt: null, resultReportedBy: null, resultChallengeClosesAt: null, resultDisputedAt: null,
        resultDisputedBySquadId: null, resultRevision: 0, tiebreakWinnerSquadId: null, updatedAt: now })
        .where(eq(matches.id, match.id));
      await tx.update(matchPlayers).set({ attendance: "unknown", checkedInAt: null, updatedAt: now })
        .where(eq(matchPlayers.matchId, match.id));
      await tx.insert(events).values({ kind: "match.not_played", matchId: match.id, userId: args.actorId,
        createdAt: now, payload: JSON.parse(JSON.stringify(snapshot)) });
      for (const player of players.filter(player => player.attendance === "no_show")) {
        await recordEvent(tx, { kind: "attendance.no_show_undone", matchId: match.id,
          payload: { playerId: player.id, reason: "match_not_played" } });
      }
    }
    await refreshRatings(tx, match.id, now);
  });
  // Jobs may already have fired while this match was off. Restore overdue local work rather
  // than depending on a one-shot QStash delivery coming back. All operations are idempotent.
  if (args.undo) {
    const [match] = await db.select().from(matches).where(eq(matches.id, args.matchId));
    const now = args.now ?? new Date();
    if (match && !match.cancelledAt) {
      if (now >= await attendanceClosesAt(db, match)) await adjudicateNoShows(db, { matchId: match.id, now });
      await revealAfterAttendanceRepair(db, match.id, now);
    }
  }
}
