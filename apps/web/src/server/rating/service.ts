import { and, asc, eq, inArray, isNull, ne } from "drizzle-orm";
import {
  accounts,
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
  attended,
  canRate,
  computePlayerRating,
  DAY_RATING_AVERAGING,
  LEGACY_DAY_RATING_AVERAGING,
  matchRatingMean,
  ratingStarsToEngineScore,
  settledArrivalRating,
  type LatenessRatingAudit,
} from "@campus-ball/shared/rating";
import { ApiError } from "../errors";
import { PODIUM_VOTE_MINIMUM_RULE } from "../match/podium-rule";
import { loadMatchForUpdate, recordEvent } from "../match/repository";
import { deriveStatus } from "../match/state";
import { retryPostgresDeadlock } from "../account/delete";
import { lockRatingInteraction, usersBlockEachOther } from "../moderation/service";
import { settleMatchMvp } from "../mvp/service";
import { ratingWindowIsOpen } from "./window";
import { attendanceWasClosed, everyoneSubmitted, ratingMembers, submittedRatingUserIds } from "./participants";
import { notifyRatingsRevealed } from "../push/rating-events";
import { bestEffortApnsSender } from "../push/runtime";
import { scheduleResultCardWarm } from "../match/result-card-warm";
import { hasMatchAttendance } from "../match/played";
import { lateRatingCandidatesSeen } from './screen-seen';

export { ratingWindowIsOpen } from "./window";

import { RATING_WINDOW_MS } from '@campus-ball/shared';
export { RATING_WINDOW_MS } from '@campus-ball/shared';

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
  /**
   * Isolation assumption: neither this transaction nor the repository connection overrides
   * PostgreSQL's default READ COMMITTED level. After a conflicting profile lock is released, the
   * separate consent SELECT below therefore sees the other transaction's committed opt-out. Under
   * REPEATABLE READ the waiter can instead abort with 40001, which the intentionally deadlock-only
   * retry wrapper does not handle; changing isolation requires revisiting this boundary.
   */
  const submission = await retryPostgresDeadlock(() => db.transaction(async (tx) => {
    // An explicit test clock is stable by contract. Production time is sampled again for every
    // transaction attempt so a deadlock retry cannot decide against a stale rating deadline.
    const now = args.now ?? new Date();
    const loaded = await loadMatchForUpdate(tx, args.matchId);
    const [match] = await tx.select({
      ratingsRevealAt: matches.ratingsRevealAt,
      homeSquadId: matches.squadId,
      awaySquadId: matches.awaySquadId,
    }).from(matches).where(eq(matches.id, args.matchId));
    if (!match) throw new ApiError("not_found", "Match not found");

    const status = deriveStatus(loaded.facts, loaded.players, loaded.roles, now);
    const initialWindowOpen = ratingWindowIsOpen({
      status,
      ratingsRevealAt: match.ratingsRevealAt,
      checkedInAt: null,
      attendance: "unknown",
      activeSquadMember: true,
      now,
    });
    if (!initialWindowOpen) {
      throw new ApiError("rsvp_closed", "The rating window is not open");
    }
    const rater = (await ratingMembers(tx, args.matchId)).find(member => member.userId === args.raterId);
    if (!rater) throw new ApiError("forbidden", "This interaction is not available");

    const [ratee] = await tx.select({
      id: matchPlayers.id,
      userId: matchPlayers.userId,
      checkedInAt: matchPlayers.checkedInAt,
      attendance: matchPlayers.attendance,
      squadId: matchPlayers.squadId,
    }).from(matchPlayers).where(and(
      eq(matchPlayers.matchId, args.matchId),
      eq(matchPlayers.id, args.playerId),
    ));
    if (!ratee) throw new ApiError("not_found", "Player not found");
    let accountBacked = false;
    let rateeAllowsCrossSquadRatings = false;
    if (ratee.userId !== null && ratee.userId !== args.raterId) {
      const lockedProfiles = await lockRatingInteraction(tx, args.raterId, ratee.userId);
      if (lockedProfiles.size === 2) {
        const accountRows = await tx.select({ userId: accounts.userId }).from(accounts)
          .where(inArray(accounts.userId, [args.raterId, ratee.userId]));
        accountBacked = new Set(accountRows.map((row) => row.userId)).size === 2;
        // This stays a separate post-lock statement: at READ COMMITTED it observes an opt-out that
        // committed while this transaction waited for the ratee's profile row.
        const [rateePreference] = await tx.select({
          allowCrossSquadRatings: profiles.allowCrossSquadRatings,
        }).from(profiles).where(eq(profiles.userId, ratee.userId));
        rateeAllowsCrossSquadRatings = rateePreference?.allowCrossSquadRatings ?? false;
      }
    }
    const blocked = ratee.userId !== null && ratee.userId !== args.raterId &&
      await usersBlockEachOther(tx, args.raterId, ratee.userId);
    // A production request may have waited on either participant profile. Explicit test clocks
    // remain stable, while wall time is sampled again at the authoritative decision boundary.
    const eligibilityNow = args.now ?? new Date();
    const currentRater = (await ratingMembers(tx, args.matchId)).find(member => member.userId === args.raterId);
    const eligibilityStatus = deriveStatus(
      loaded.facts,
      loaded.players,
      loaded.roles,
      eligibilityNow,
    );
    const windowOpen = ratingWindowIsOpen({
      status: eligibilityStatus,
      ratingsRevealAt: match.ratingsRevealAt,
      checkedInAt: rater.checkedInAt ? new Date(rater.checkedInAt) : null,
      attendance: rater.attendance,
      activeSquadMember: currentRater?.activeSquadMember === true,
      now: eligibilityNow,
    });
    if (!windowOpen) {
      throw new ApiError("rsvp_closed", "The rating window is not open");
    }
    const eligibleRater = accountBacked && currentRater ? currentRater : null;
    const eligibleRatee = accountBacked ? ratee : { ...ratee, userId: null };
    if (!canRate(eligibleRater, eligibleRatee, {
      windowOpen,
      blocked,
      homeSquadId: match.homeSquadId,
      awaySquadId: match.awaySquadId,
      rateeAllowsCrossSquadRatings,
    })) {
      // Existing clients keep useful local explanations while a block stays deliberately generic.
      if (!ratee.userId || !attended(ratee)) {
        throw new ApiError("forbidden", "Only a checked-in member may be rated");
      }
      if (ratee.userId === args.raterId) {
        throw new ApiError("forbidden", "You cannot rate yourself");
      }
      throw new ApiError("forbidden", "This interaction is not available");
    }
    const rateeId = ratee.userId;
    if (!rateeId) throw new Error("Rating eligibility admitted an accountless player");

    await tx.insert(ratings).values({
      matchId: args.matchId,
      raterId: args.raterId,
      rateeId,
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
      createdAt: eligibilityNow,
    });

    return { matchId: args.matchId, playerId: ratee.id, stars: args.input.stars };
  }));
  // Submission has committed. Quorum is rechecked under the same match lock as scheduled reveal.
  await maybeRevealRatingsEarly(db, args.matchId, args.now);
  return submission;
}

export async function maybeRevealRatingsEarly(db: Db, matchId: string, now?: Date): Promise<void> {
  try {
    const outcome = await revealRatings(db, { matchId, now, onlyIfEveryoneRated: true });
    if (outcome.status === "revealed") {
      await notifyRatingsRevealed(db, bestEffortApnsSender(), matchId);
    }
  } catch (error) {
    // Never turn a durable submission/attendance close into a false failure. The scheduled job remains.
    console.error("[rating] Early reveal failed", { matchId, error });
  }
}

/** The scheduled reveal may already have skipped a match with no attendance. A late repair
 * must not depend on that one-shot delivery being repeated. */
export async function revealAfterAttendanceRepair(db: Db, matchId: string, now = new Date()): Promise<void> {
  const [match] = await db.select({ revealAt: matches.ratingsRevealAt }).from(matches).where(eq(matches.id, matchId));
  if (match?.revealAt && now >= match.revealAt) {
    const outcome = await revealRatings(db, { matchId, now });
    if (outcome.status === "revealed") await notifyRatingsRevealed(db, bestEffortApnsSender(), matchId);
  } else await maybeRevealRatingsEarly(db, matchId, now);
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
    // #328: the match score is median-anchored. The spread stays the raw ratings' own, about their mean.
    const score = matchRatingMean(scores, DAY_RATING_AVERAGING, "engine");
    const mean = matchRatingMean(scores, LEGACY_DAY_RATING_AVERAGING, "engine");
    const variance = scores.length < 2
      ? null
      : scores.reduce((sum, value) => sum + (value - mean) ** 2, 0) / scores.length;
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

/** A history row as the window ordering sees it: when it ended, and how to break a tie. */
export type OrderableMatch = {
  matchId: string;
  kickoffAt: Date;
  durationMin: number;
  endedAt?: Date | null;
};

/**
 * The rating window's chronology — **by match end, and extracted so a test can reach it.**
 *
 * It was six lines inside `revealRatings`' transaction, which is the shape that cost this
 * project four defects in one night: a decision taken where nothing can mutate it. The database
 * test around it needs sixty lines of fixture to move one match, so in practice the ordering was
 * asserted only as a side effect of a rating coming out right.
 *
 * **End rather than kickoff, because end is the key reveals actually fire on** — the schedule is
 * `kickoffAt + durationMin + RATING_WINDOW_MS`. Keyed on end the ordinary case is ordered by
 * construction and this sort is a safety net for retries; keyed on kickoff it was a repair the
 * common path relied on. Same output, different guarantee.
 *
 * Match id breaks ties so two matches ending in the same minute order stably rather than by
 * whatever the query planner happened to return.
 */
export function orderByMatchEnd<T extends OrderableMatch>(rows: readonly T[]): T[] {
  const endsAt = (row: OrderableMatch) =>
    row.endedAt?.getTime() ?? row.kickoffAt.getTime() + row.durationMin * 60_000;
  return [...rows].sort((left, right) =>
    endsAt(left) - endsAt(right) || left.matchId.localeCompare(right.matchId));
}

/**
 * What this match did to a rating: the window without it, and the window with it — CV-60.
 *
 * **`before` used to be `profiles.rating`, the value standing when the reveal job fired.** That
 * is a fact about scheduling; the column exists to explain a movement, which is a fact about
 * chronology. Reveals run in end order but retries and replays do not, so a row could record a
 * `before` that no reading of the history would reproduce.
 *
 * Both halves now come from the same ordered window, so a row answers what it is asked — the
 * number without this game, and the number with it.
 *
 * **Extracted because the difference is invisible from the database tests.** For a first rating
 * both definitions give the starting rating, and once a profile is in step with its window they
 * agree again — every case the existing fixtures build is a case where the change cannot be
 * seen. A green suite proved nothing here, so the decision moved to where a test can address it
 * directly. That is the same move CV-61 needed one commit earlier.
 */
export function windowRatings(
  chronological: readonly { matchId: string; score: number; raterCount: number }[],
  currentMatchId: string,
): { before: number; after: number } {
  const engineInput = (rows: readonly { score: number; raterCount: number }[]) =>
    rows.map(({ score, raterCount }) => ({ score, raterCount }));
  return {
    before: computePlayerRating(engineInput(
      chronological.filter((row) => row.matchId !== currentMatchId),
    )),
    after: computePlayerRating(engineInput(chronological)),
  };
}

export async function revealRatings(
  db: Db,
  args: { matchId: string; now?: Date; onlyIfEveryoneRated?: boolean },
): Promise<RatingRevealOutcome> {
  const now = args.now ?? new Date();
  const outcome = await db.transaction<RatingRevealOutcome>(async (tx) => {
    const loaded = await loadMatchForUpdate(tx, args.matchId);
    const [match] = await tx.select({
      ratingsRevealAt: matches.ratingsRevealAt,
      ratingsRevealedAt: matches.ratingsRevealedAt,
      homeSquadId: matches.squadId,
      awaySquadId: matches.awaySquadId,
      awaySquadAcceptedAt: matches.awaySquadAcceptedAt,
      awaySquadDeclinedAt: matches.awaySquadDeclinedAt,
    }).from(matches).where(eq(matches.id, args.matchId));
    if (!match) throw new ApiError("not_found", "Match not found");
    if (loaded.facts.cancelledAt || !await hasMatchAttendance(tx, args.matchId)) {
      return { status: "skipped", updatedPlayers: 0 };
    }
    const status = deriveStatus(loaded.facts, loaded.players, loaded.roles, now);
    const decision = ratingRevealDecision({ status, ...match, now });
    if (decision === "already_revealed") {
      return { status: "already_revealed", updatedPlayers: 0 };
    }
    if (args.onlyIfEveryoneRated) {
      if (status !== "completed" || match.ratingsRevealAt === null ||
          !await attendanceWasClosed(tx, args.matchId) ||
          !everyoneSubmitted((await ratingMembers(tx, args.matchId)).flatMap(member => member.userId ? [member.userId] : []),
            await submittedRatingUserIds(tx, args.matchId)) ||
          !await lateRatingCandidatesSeen(tx, args.matchId)) {
        return { status: "skipped", updatedPlayers: 0 };
      }
    }
    if (decision === "not_due" && !args.onlyIfEveryoneRated) {
      throw new ApiError("rsvp_closed", "Ratings cannot be revealed before the window closes");
    }
    if (decision === "ineligible") return { status: "skipped", updatedPlayers: 0 };

    /**
     * CV-189. Eligibility is decided when a rating is submitted. A later block stops future
     * interaction but does not erase an already accepted rating: block rows disappear on unblock,
     * so filtering here would make the result depend on transient state rather than what was true
     * when the write occurred. The database test pins this as an explicit product decision.
     */
    const rows = await tx.select({
      rateeId: ratings.rateeId,
      overall: ratings.overall,
    }).from(ratings).where(and(eq(ratings.matchId, args.matchId), ne(ratings.raterId, ratings.rateeId)));
    const aggregates = ratingAggregates(rows);
    const arrivalRows = await tx.select().from(matchPlayers).where(eq(matchPlayers.matchId, args.matchId));
    const arrivalByUser = new Map(arrivalRows.flatMap(player => player.userId ? [[player.userId, player] as const] : []));
    const arrivalAudits: Record<string, LatenessRatingAudit> = {};
    for (const aggregate of aggregates) {
      const player = arrivalByUser.get(aggregate.rateeId);
      arrivalAudits[aggregate.rateeId] = settledArrivalRating({
        rawEngineScore: aggregate.score, averaging: DAY_RATING_AVERAGING, raterCount: aggregate.raterCount, kickoffAt: loaded.facts.kickoffAt,
        checkedInAt: player?.checkedInAt ?? null, attendance: player?.attendance ?? 'unknown',
        firstCommittedAt: player?.firstCommittedAt, arrangedArrivalAt: player?.arrangedArrivalAt,
        addedAfterFullTimeAt: player?.addedAfterFullTimeAt,
      });
    }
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
        durationMin: matches.durationMin,
        endedAt: matches.endedAt,
        score: ratingHistory.matchScore,
        raterCount: ratingHistory.raterCount,
      }).from(ratingHistory)
        .innerJoin(matches, eq(matches.id, ratingHistory.matchId))
        .where(and(eq(ratingHistory.userId, aggregate.rateeId), isNull(matches.cancelledAt)));
      /**
       * **Ordered by match END, which is the key reveals actually fire on — CV-61.**
       *
       * The reveal is scheduled at `kickoffAt + durationMin + RATING_WINDOW_MS`, which is end
       * plus the shared rating window, so **reveal order is end order**. Keyed here on end, a
       * long early match and a short later one on the same day — is ordered *by construction*:
       * the match being revealed is genuinely the newest, and the sort below is a safety net for
       * retries and out-of-band replays rather than a repair the common path depends on.
       *
       * Keyed on kickoff it still came out right, because the sort corrected it every time. That
       * is the difference Claude New named when filing this: a defect that cannot happen versus
       * one that is reliably fixed. The engine's last-ten slice is positional, so whichever key
       * is used has to be the one the ordering actually follows.
       *
       * Match id remains the tie-break, so two matches ending in the same minute order stably
       * rather than by whatever the query planner returned.
       */
      const chronologicalHistory = orderByMatchEnd([...history, {
        matchId: args.matchId,
        kickoffAt: loaded.facts.kickoffAt,
        durationMin: loaded.facts.durationMin,
        endedAt: loaded.facts.endedAt,
        score: arrivalAudits[aggregate.rateeId]!.adjustedEngineScore,
        raterCount: aggregate.raterCount,
      }]);
      const { before, after } = windowRatings(chronologicalHistory, args.matchId);
      await tx.insert(ratingHistory).values({
        userId: aggregate.rateeId,
        matchId: args.matchId,
        before,
        after,
        matchScore: arrivalAudits[aggregate.rateeId]!.adjustedEngineScore,
        raterCount: aggregate.raterCount,
        ratingsStdDev: aggregate.stdDev,
      });
      await tx.update(profiles).set({ rating: after, updatedAt: now })
        .where(eq(profiles.userId, aggregate.rateeId));
    }

    await recordEvent(tx, { kind: "rating.lateness.applied", matchId: args.matchId, createdAt: now,
      payload: { revision: 1, players: arrivalAudits } });

    const mvp = await settleMatchMvp(tx, {
      matchId: args.matchId,
      homeSquadId: match.homeSquadId,
      awaySquadId: match.awaySquadId && match.awaySquadAcceptedAt && !match.awaySquadDeclinedAt
        ? match.awaySquadId
        : null,
      awardedAt: now,
    });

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
        mvpContests: mvp.contests,
        mvpAwards: mvp.awards,
        // #367: the podium this reveal is shown under; earlier reveals keep theirs.
        podiumRule: PODIUM_VOTE_MINIMUM_RULE,
      },
    });
    return { status: "revealed", updatedPlayers: aggregates.length };
  });
  if (outcome.status === "revealed") scheduleResultCardWarm(db, args.matchId);
  return outcome;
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
