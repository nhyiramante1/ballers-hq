import { readFileSync } from "node:fs";
import type { Db } from "@campus-ball/db";
import { describe, expect, it, vi } from "vitest";

import type { DbLike } from "../match/repository";
import {
  interactionUserPairIds,
  lockRatingInteraction,
} from "../moderation/service";
import {
  persistedRatingScore,
  ratingRevealDecision,
  scheduledRatingRevealAt,
  submitRating,
} from "./service";

const NOW = new Date("2026-08-17T18:00:00.000Z");
const KICKOFF = new Date("2026-08-16T16:00:00.000Z");

describe("rating policy", () => {
  it("schedules reveal 16 hours after the match ends", () => {
    expect(scheduledRatingRevealAt(KICKOFF, 90)).toEqual(
      new Date(KICKOFF.getTime() + 90 * 60_000 + 16 * 60 * 60_000),
    );
  });

  it("converts stars to the integer persistence boundary", () => {
    expect(persistedRatingScore(4.25)).toBe(90);
  });

  it("does not reveal completed-match ratings before their deadline", () => {
    expect(ratingRevealDecision({
      status: "completed",
      ratingsRevealAt: new Date(NOW.getTime() + 1),
      ratingsRevealedAt: null,
      now: NOW,
    })).toBe("not_due");
  });
});

describe("rating-interaction serialization", () => {
  it("sorts either direction to one key and locks retained profile rows", async () => {
    const forUpdate = vi.fn(async () => [{ userId: "user-a" }, { userId: "user-z" }]);
    const orderBy = vi.fn(() => ({ for: forUpdate }));
    const where = vi.fn(() => ({ orderBy }));
    const from = vi.fn(() => ({ where }));
    const select = vi.fn(() => ({ from }));

    expect(interactionUserPairIds("user-z", "user-a")).toEqual(["user-a", "user-z"]);
    expect(interactionUserPairIds("user-a", "user-z")).toEqual(["user-a", "user-z"]);
    await expect(lockRatingInteraction(
      { select } as unknown as DbLike,
      "user-z",
      "user-a",
    )).resolves.toEqual(new Set(["user-a", "user-z"]));

    expect(orderBy).toHaveBeenCalledOnce();
    expect(forUpdate).toHaveBeenCalledWith("update");
  });

  it("keeps the pair lock before every block relation read or write", () => {
    // PGlite is deliberately single-connection, so a concurrent transaction probe passes even
    // when these locks are deleted. This source guard stands in only for the two facts PGlite
    // cannot exercise: acquiring the pair lock before reading/writing the relation, and sampling
    // production time inside each retried transaction. A real two-session PostgreSQL interleaving
    // test would replace it; the behavioural deadlock test below already pins the retry itself.
    const ratingSource = readFileSync(new URL("./service.ts", import.meta.url), "utf8");
    const moderationSource = readFileSync(new URL("../moderation/service.ts", import.meta.url), "utf8");
    const section = (source: string, start: string, end: string) => {
      const fromIndex = source.indexOf(start);
      const toIndex = source.indexOf(end, fromIndex + start.length);
      expect(fromIndex).toBeGreaterThanOrEqual(0);
      expect(toIndex).toBeGreaterThan(fromIndex);
      return source.slice(fromIndex, toIndex);
    };
    const before = (source: string, first: string, second: string) => {
      expect(source.indexOf(first)).toBeGreaterThanOrEqual(0);
      expect(source.indexOf(second)).toBeGreaterThan(source.indexOf(first));
    };
    const submissionSource = section(
      ratingSource,
      "export async function submitRating",
      "type Aggregate",
    );
    const ratingLockSource = section(
      moderationSource,
      "export async function lockRatingInteraction",
      "export async function usersBlockEachOther",
    );
    const consentReadSource = section(
      submissionSource,
      "const [rateePreference] = await tx.select",
      "rateeAllowsCrossSquadRatings =",
    );

    before(
      submissionSource,
      "await lockRatingInteraction",
      "allowCrossSquadRatings: profiles.allowCrossSquadRatings",
    );
    before(
      submissionSource,
      "allowCrossSquadRatings: profiles.allowCrossSquadRatings",
      "await usersBlockEachOther",
    );
    before(submissionSource, "await usersBlockEachOther", "const eligibilityNow");
    before(submissionSource, "const eligibilityNow", "if (!canRate");
    before(submissionSource, "db.transaction", "const now = args.now ?? new Date()");
    expect(consentReadSource).toContain(".from(profiles)");
    expect(consentReadSource).toContain(".where(eq(profiles.userId, ratee.userId))");
    expect(ratingLockSource).not.toContain("allowCrossSquadRatings");
    before(
      section(moderationSource, "export async function blockUser", "export async function unblockUser"),
      "await lockRatingInteraction",
      "insert(userBlocks)",
    );
    before(
      section(moderationSource, "export async function unblockUser", "export async function listUserBlocks"),
      "await lockRatingInteraction",
      "delete(userBlocks)",
    );
  });

  it("pins consent serialization to the repository's READ COMMITTED default", () => {
    const submissionSource = readFileSync(new URL("./service.ts", import.meta.url), "utf8");
    const databaseSource = readFileSync(
      new URL("../../../../../packages/db/src/index.ts", import.meta.url),
      "utf8",
    );
    const start = submissionSource.indexOf("export async function submitRating");
    const end = submissionSource.indexOf("type Aggregate", start);
    const submission = submissionSource.slice(start, end);

    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    expect(submission).toContain("PostgreSQL's default READ COMMITTED");
    expect(submission).not.toMatch(/isolationLevel\s*:/);
    expect(databaseSource).not.toMatch(/isolationLevel\s*:/);
    expect(databaseSource).not.toMatch(/SET\s+(?:SESSION\s+)?TRANSACTION\s+ISOLATION\s+LEVEL/i);
  });

  it("restarts rating submission after PostgreSQL aborts its transaction for a deadlock", async () => {
    const afterRetry = new Error("fresh transaction reached");
    const transaction = vi.fn()
      .mockRejectedValueOnce(Object.assign(new Error("deadlock"), { code: "40P01" }))
      .mockRejectedValueOnce(afterRetry);

    await expect(submitRating({ transaction } as unknown as Db, {
      matchId: "match-1",
      playerId: "player-1",
      raterId: "rater-1",
      input: { stars: 4 },
      now: NOW,
    })).rejects.toBe(afterRetry);
    expect(transaction).toHaveBeenCalledTimes(2);
  });
});
