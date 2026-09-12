import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

import type { DbLike } from "../match/repository";
import {
  interactionUserPairIds,
  lockInteractionUserPair,
} from "../moderation/service";
import {
  persistedRatingScore,
  ratingRevealDecision,
  scheduledRatingRevealAt,
} from "./service";

const NOW = new Date("2026-08-17T18:00:00.000Z");
const KICKOFF = new Date("2026-08-16T16:00:00.000Z");

describe("rating policy", () => {
  it("schedules reveal 24 hours after the match ends", () => {
    expect(scheduledRatingRevealAt(KICKOFF, 90)).toEqual(
      new Date(KICKOFF.getTime() + 90 * 60_000 + 24 * 60 * 60_000),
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

describe("interaction user-pair serialization", () => {
  it("sorts either direction to one key and takes row locks", async () => {
    const forUpdate = vi.fn(async () => []);
    const orderBy = vi.fn(() => ({ for: forUpdate }));
    const where = vi.fn(() => ({ orderBy }));
    const from = vi.fn(() => ({ where }));
    const select = vi.fn(() => ({ from }));

    expect(interactionUserPairIds("user-z", "user-a")).toEqual(["user-a", "user-z"]);
    expect(interactionUserPairIds("user-a", "user-z")).toEqual(["user-a", "user-z"]);
    await lockInteractionUserPair({ select } as unknown as DbLike, "user-z", "user-a");

    expect(orderBy).toHaveBeenCalledOnce();
    expect(forUpdate).toHaveBeenCalledWith("update");
  });

  it("keeps the pair lock before every block relation read or write", () => {
    // PGlite is deliberately single-connection, so a concurrent transaction probe passes even
    // when these locks are deleted. This guard covers placement; the database cases cover both
    // committed orders and both directions, while independent review checks the lock boundary.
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

    before(
      section(ratingSource, "export async function submitRating", "type Aggregate"),
      "await lockInteractionUserPair",
      "await usersBlockEachOther",
    );
    before(
      section(moderationSource, "export async function blockUser", "export async function unblockUser"),
      "await lockInteractionUserPair",
      "insert(userBlocks)",
    );
    before(
      section(moderationSource, "export async function unblockUser", "export async function listUserBlocks"),
      "await lockInteractionUserPair",
      "delete(userBlocks)",
    );
  });
});
