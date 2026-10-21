import { events, matches, type Db } from "@campus-ball/db";
import { eq } from "drizzle-orm";
import { OPEN_MATCH_CAP_MIN, matchScheduledEnd } from "@campus-ball/shared/match-rules";
import { ApiError } from "../errors";
import { loadSquadMatchAuthority } from "./authority";
import { loadMatchForUpdate } from "./repository";
import { deriveStatus } from "./state";
import type { QStashClient } from "../qstash/client";
import { syncMatchClockJobs } from "../qstash/match-clock";
import { scheduleResultCardWarm } from "./result-card-warm";
import { latestClockEvent, manualFullTimeUndoUntil, clockEventTime } from "./clock-record";
import { RATING_WINDOW_MS } from '@campus-ball/shared';

export type EndMatchOutcome = "ended" | "already_ended";

export async function endMatch(db: Db, client: QStashClient | null, args: {
  matchId: string; actorId: string; now?: Date;
  /** Server-only signed cap job. Never populated from match API input. */
  automatic?: boolean;
}): Promise<EndMatchOutcome> {
  const result = await db.transaction(async tx => {
    const loaded = await loadMatchForUpdate(tx, args.matchId);
    const match = loaded.match!;
    const now = args.now ?? new Date();
    const authority = await loadSquadMatchAuthority(tx, match, args.actorId, now);
    if (!args.automatic && !authority.canManageMatch) {
      throw new ApiError("forbidden", "Only the caller or a squad owner or manager can end this match");
    }
    if (match.cancelledAt) throw new ApiError("rsvp_closed", "This match was cancelled");
    const previous = await latestClockEvent(tx, match.id);
    if (match.endedAt) return { outcome: "already_ended" as const, clockEventId: previous?.id };
    if (now < match.kickoffAt) throw new ApiError("rsvp_closed", "A match cannot end before kickoff");
    const status = deriveStatus(loaded.facts, loaded.players, loaded.roles, now);
    const cap = matchScheduledEnd(match.kickoffAt, OPEN_MATCH_CAP_MIN);
    if (args.automatic && (match.durationMin !== OPEN_MATCH_CAP_MIN || now < cap ||
        loaded.facts.publishedAt === null || loaded.facts.ratingsRevealedAt !== null)) {
      throw new ApiError("rsvp_closed", "Automatic close is not due for this match");
    }
    if (status !== "live" && !(args.automatic && status === "completed")) throw new ApiError("rsvp_closed", "This match has already ended");
    const endedAt = args.automatic ? cap : now;
    const ratingsRevealAt = new Date(endedAt.getTime() + RATING_WINDOW_MS);
    await tx.update(matches).set({ endedAt, ratingsRevealAt, status: "completed", updatedAt: now }).where(eq(matches.id, match.id));
    const clockEventId = crypto.randomUUID();
    await tx.insert(events).values({ id: clockEventId, kind: "match.ended", matchId: match.id,
      userId: args.automatic ? null : args.actorId, createdAt: clockEventTime(previous, now),
      payload: { endedAt: endedAt.toISOString(), ratingsRevealAt: ratingsRevealAt.toISOString(), ...(args.automatic ? { automatic: true } : {}) } });
    return { outcome: "ended" as const, clockEventId };
  });
  if (result.outcome === "ended") scheduleResultCardWarm(db, args.matchId);
  if (client && result.clockEventId) await syncMatchClockJobs(db, client, { matchId: args.matchId, clockEventId: result.clockEventId, now: args.now });
  return result.outcome;
}

export async function undoFullTime(db: Db, client: QStashClient | null, args: {
  matchId: string; actorId: string; now?: Date;
}): Promise<"undone" | "already_undone"> {
  const result = await db.transaction(async tx => {
    const loaded = await loadMatchForUpdate(tx, args.matchId);
    const match = loaded.match!;
    const now = args.now ?? new Date();
    if (!(await loadSquadMatchAuthority(tx, match, args.actorId, now)).canManageMatch) {
      throw new ApiError("forbidden", "Only a match controller can undo Full time");
    }
    const event = await latestClockEvent(tx, match.id);
    if (!match.endedAt && !match.cancelledAt && event?.kind === "match.full_time_undone") {
      return { outcome: "already_undone" as const, clockEventId: event.id };
    }
    const until = manualFullTimeUndoUntil(match, event);
    if (!until || now < match.endedAt! || now >= until) {
      throw new ApiError("rsvp_closed", "Full time can only be undone within five minutes, before the safety close");
    }
    const ratingsRevealAt = new Date(matchScheduledEnd(match.kickoffAt, match.durationMin).getTime() + RATING_WINDOW_MS);
    await tx.update(matches).set({ endedAt: null, ratingsRevealAt, status: "live", updatedAt: now }).where(eq(matches.id, match.id));
    const clockEventId = crypto.randomUUID();
    await tx.insert(events).values({ id: clockEventId, kind: "match.full_time_undone", matchId: match.id,
      userId: args.actorId, createdAt: clockEventTime(event, now), payload: { endedEventId: event!.id, endedAt: match.endedAt!.toISOString(), ratingsRevealAt: ratingsRevealAt.toISOString() } });
    return { outcome: "undone" as const, clockEventId };
  });
  if (client) await syncMatchClockJobs(db, client, { matchId: args.matchId, clockEventId: result.clockEventId, now: args.now });
  return result.outcome;
}
