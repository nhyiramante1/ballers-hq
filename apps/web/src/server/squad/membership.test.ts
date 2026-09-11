import type { Db } from "@campus-ball/db";
import { describe, expect, it } from "vitest";

import { ApiError } from "../errors";
import {
  MAX_POPULAR_SQUADS,
  createSquad,
  isUniqueConstraintViolation,
  popularSquads,
  searchSquads,
} from "./membership";

const failOnAccessDb = new Proxy({} as Db, {
  get(_target, property) {
    throw new Error(`Unexpected database access through ${String(property)}`);
  },
});

describe("squad membership decisions before SQL", () => {
  it("refuses a name with nothing to build a handle from", async () => {
    await expect(createSquad(failOnAccessDb, {
      userId: "10000000-0000-4000-8000-000000000001",
      input: { name: "!!!" },
    })).rejects.toThrow(ApiError);
  });

  it("returns nothing for an empty query rather than every squad", async () => {
    await expect(searchSquads(failOnAccessDb, "   ")).resolves.toEqual([]);
  });

  it("bounds the search query before it reaches SQL", async () => {
    await expect(searchSquads(failOnAccessDb, "x".repeat(41)))
      .rejects.toMatchObject({ code: "validation_failed" });
  });

  it("rejects invalid popularity limits before they reach SQL", async () => {
    for (const limit of [0, -1, 1.5, Number.NaN, MAX_POPULAR_SQUADS + 1]) {
      await expect(popularSquads(failOnAccessDb, limit))
        .rejects.toMatchObject({ code: "validation_failed" });
    }
  });

  it("recognises the database race loser so it can receive the normal collision error", () => {
    expect(isUniqueConstraintViolation({ code: "23505" })).toBe(true);
    expect(isUniqueConstraintViolation({ code: "40P01" })).toBe(false);
    expect(isUniqueConstraintViolation(new Error("boom"))).toBe(false);
  });
});
