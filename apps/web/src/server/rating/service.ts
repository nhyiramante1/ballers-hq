import { and, asc, eq, inArray } from "drizzle-orm";
import {
  events,
  matchPlayers,
  matches,
  profiles,
  ratingHistory,
  ratings,
  type Db,
} from "@campus-ball/db";
import type { MatchStatus, RatePlayerInput, RatingSubmission } from "@campus-ball/shared";
import {
  computePlayerRating,
  ratingStarsToEngineScore,
} from "@campus-ball/shared/rating";
import { ApiError } from "../errors";
import { loadMatchForUpdate, recordEvent } from "../match/repository";
import { deriveStatus } from "../match/state";

/** The owner-approved double-blind window: 24 hours after the match ends. */
export const RATING_WINDOW_MS = 24 * 60 * 60_000;

/** One declaration for the initial schedule policy, so a future quorum policy is one seam. */
export function scheduledRatingRevealAt(
  kickoffAt: Date,
  durationMin: number,
): Date {
  return new Date(kickoffAt.getTime() + durationMin * 60_000 + RATING_WINDOW_MS);
}

/**
 * The applied database column is an integer even though the rating engine deliberately keeps
 * floating-point precision. Keep the lossy boundary named and tested instead of relying on an
 * implicit PostgreSQL assignment cast whose rounding can vary with the sent parameter type.
 */
export function persistedRatingScore(stars: number): number {
  return Math.round(ratingStarsToEngineScore(stars));
}

export function ratingWindowIsOpen(args: {
  status: MatchStatus;
  ratingsRevealAt: Date | null;
  checkedInAt: Date | null;
  now: Date;
}): boolean {
  return args.status === "completed" &&
    args.checkedInAt !== null &&
    args.ratingsRevealAt !== null &&
    args.now < args.ratingsRevealAt;
}

export function ratingRevealDecision(args: {
  status: MatchStatus;
  ratingsRevealAt: Date | null;
  ratingsRevealedAt: Date | null;
  now: Date;
}): "reveal" | "already_revealed" | "not_due" | "ineligible" {
  if (args.ratingsRevealedAt) return "already_revealed";
  if (args.status === "cancelled" || args.ratingsRevealAt === null) return "ineligible";
  if (args.now < args.ratingsRevealAt) return "not_due";
  return args.status === "completed" ? "reveal" : "ineligible";
}

export async function submitRating(
  db: Db,
  args: {
    matchId: string;
    playerId: string;
    raterId: string;
    input: RatePlayerInput;
    now?: Date;
  },
): Promise<RatingSubmission> {
  const now = args.now ?? new Date();
  return db.transaction(async (tx) => {
    const loaded = await loadMatchForUpdate(tx, args.matchId);
    const [match] = await tx.select({
      ratingsRevealAt: matches.ratingsRevealAt,
    }).from(matches).where(eq(matches.id, args.matchId));
    if (!match) throw new ApiError("not_found", "Match not found");

    const status = deriveStatus(loaded.facts, loaded.players, loaded.roles, now);
    const [rater] = await tx.select({
      userId: matchPlayers.userId,
      checkedInAt: matchPlayers.checkedInAt,
    }).from(matchPlayers).where(and(
      eq(matchPlayers.matchId, args.matchId),
      eq(matchPlayers.userId, args.raterId),
    ));
    if (!rater || !ratingWindowIsOpen({
      status,
      ratingsRevealAt: match.ratingsRevealAt,
      checkedInAt: rater.checkedInAt,
      now,
    })) {
      throw new ApiError("rsvp_closed", "The rating window is not open");
    }

    const [ratee] = await tx.select({
      id: matchPlayers.id,
      userId: matchPlayers.userId,
      checkedInAt: matchPlayers.checkedInAt,
    }).from(matchPlayers).where(and(
      eq(matchPlayers.matchId, args.matchId),
      eq(matchPlayers.id, args.playerId),
    ));
    if (!ratee) throw new ApiError("not_found", "Player not found");
    if (!ratee.userId || ratee.checkedInAt === null) {
      throw new ApiError("forbidden", "Only a checked-in member may be rated");
    }
    if (ratee.userId === args.raterId) {
      throw new ApiError("forbidden", "You cannot rate yourself");
    }

    await tx.insert(ratings).values({
      matchId: args.matchId,
      raterId: args.raterId,
      rateeId: ratee.userId,
      overall: persistedRatingScore(args.input.stars),
    }).onConflictDoUpdate({
      target: [ratings.matchId, ratings.raterId, ratings.rateeId],
      set: { overall: persistedRatingScore(args.input.stars) },
    });
    await recordEvent(tx, {
      kind: "rating.submitted",
      matchId: args.matchId,
      userId: args.raterId,
      payload: { playerId: ratee.id },
    });

    return { matchId: args.matchId, playerId: ratee.id, stars: args.input.stars };
  });
}

type Aggregate = { rateeId: string; score: number; raterCount: number; stdDev: number | null };

function ratingAggregates(rows: readonly { rateeId: string; overall: number }[]): Aggregate[] {
  const grouped = new Map<string, number[]>();
  for (const row of rows) {
    const scores = grouped.get(row.rateeId) ?? [];
    scores.push(row.overall);
    grouped.set(row.rateeId, scores);
  }
  return [...grouped.entries()].map(([rateeId, scores]) => {
    const score = scores.reduce((sum, value) => sum + value, 0) / scores.length;
    const variance = scores.length < 2
      ? null
      : scores.reduce((sum, value) => sum + (value - score) ** 2, 0) / scores.length;
    return {
      rateeId,
      score,
      raterCount: scores.length,
      stdDev: variance === null ? null : Math.sqrt(variance),
    };
  }).sort((left, right) => left.rateeId.localeCompare(right.rateeId));
}

export type RatingRevealOutcome =
  | { status: "revealed"; updatedPlayers: number }
  | { status: "already_revealed" | "skipped"; updatedPlayers: 0 };

export async function revealRatings(
  db: Db,
  args: { matchId: string; now?: Date },
): Promise<RatingRevealOutcome> {
  const now = args.now ?? new Date();
  return db.transaction(async (tx) => {
    const loaded = await loadMatchForUpdate(tx, args.matchId);
    const [match] = await tx.select({
      ratingsRevealAt: matches.ratingsRevealAt,
      ratingsRevealedAt: matches.ratingsRevealedAt,
    }).from(matches).where(eq(matches.id, args.matchId));
    if (!match) throw new ApiError("not_found", "Match not found");
    const status = deriveStatus(loaded.facts, loaded.players, loaded.roles, now);
    const decision = ratingRevealDecision({ status, ...match, now });
    if (decision === "already_revealed") {
      return { status: "already_revealed", updatedPlayers: 0 };
    }
    if (decision === "not_due") {
      throw new ApiError("rsvp_closed", "Ratings cannot be revealed before the window closes");
    }
    if (decision === "ineligible") return { status: "skipped", updatedPlayers: 0 };

    const rows = await tx.select({
      rateeId: ratings.rateeId,
      overall: ratings.overall,
    }).from(ratings).where(eq(ratings.matchId, args.matchId));
    const aggregates = ratingAggregates(rows);
    const rateeIds = aggregates.map((aggregate) => aggregate.rateeId);
    const lockedProfiles = rateeIds.length === 0 ? [] : await tx.select({
      userId: profiles.userId,
      rating: profiles.rating,
    }).from(profiles).where(inArray(profiles.userId, rateeIds))
      .orderBy(asc(profiles.userId)).for("update");
    const profileById = new Map(lockedProfiles.map((profile) => [profile.userId, profile]));
    if (profileById.size !== rateeIds.length) {
      throw new Error("A rated user has no player profile");
    }

    for (const aggregate of aggregates) {
      const profile = profileById.get(aggregate.rateeId);
      if (!profile) throw new Error("A rated user has no player profile");
      const history = await tx.select({
        matchId: ratingHistory.matchId,
        kickoffAt: matches.kickoffAt,
        score: ratingHistory.matchScore,
        raterCount: ratingHistory.raterCount,
      }).from(ratingHistory)
        .innerJoin(matches, eq(matches.id, ratingHistory.matchId))
        .where(eq(ratingHistory.userId, aggregate.rateeId));
      /**
       * Reveals run in match-end order, not necessarily kickoff order: a long earlier match
       * can reveal after a short later one. The engine's last-ten slice is positional, so
       * appending the current match would silently force an older result into the window.
       * Rebuild the chronology explicitly; match id is the stable tie-break for equal starts.
       */
      const chronologicalHistory = [...history, {
        matchId: args.matchId,
        kickoffAt: loaded.facts.kickoffAt,
        score: aggregate.score,
        raterCount: aggregate.raterCount,
      }].sort((left, right) =>
        left.kickoffAt.getTime() - right.kickoffAt.getTime() ||
        left.matchId.localeCompare(right.matchId));
      const after = computePlayerRating(chronologicalHistory.map(({ score, raterCount }) => ({
        score,
        raterCount,
      })));
      await tx.insert(ratingHistory).values({
        userId: aggregate.rateeId,
        matchId: args.matchId,
        before: profile.rating,
        after,
        matchScore: aggregate.score,
        raterCount: aggregate.raterCount,
        ratingsStdDev: aggregate.stdDev,
      });
      await tx.update(profiles).set({ rating: after, updatedAt: now })
        .where(eq(profiles.userId, aggregate.rateeId));
    }

    await tx.update(ratings).set({ revealedAt: now }).where(eq(ratings.matchId, args.matchId));
    await tx.update(matches).set({
      ratingsRevealedAt: now,
      status: "settled",
      updatedAt: now,
    }).where(eq(matches.id, args.matchId));
    await recordEvent(tx, {
      kind: "ratings.revealed",
      matchId: args.matchId,
      payload: {
        ratedPlayers: aggregates.length,
        submittedRatings: rows.length,
      },
    });
    return { status: "revealed", updatedPlayers: aggregates.length };
  });
}

export async function ratingRevealAtForMatch(db: Db, matchId: string): Promise<Date | null> {
  const [row] = await db.select({ ratingsRevealAt: matches.ratingsRevealAt })
    .from(matches).where(eq(matches.id, matchId));
  return row?.ratingsRevealAt ?? null;
}

export async function ratingRevealWasScheduled(db: Db, matchId: string): Promise<boolean> {
  const [row] = await db.select({ id: events.id }).from(events).where(and(
    eq(events.matchId, matchId),
    eq(events.kind, "qstash.rating_reveal.scheduled"),
  ));
  return row !== undefined;
}
