import { describe, expect, it } from "vitest";

import { MATCH_STATUS } from "../types";
import { ALL_MATCH_STATUSES, acceptsMatchActions } from "./index";

describe("acceptsMatchActions", () => {
  /**
   * Stated as a `Record` so the compiler demands an answer for a status added later.
   * The value of this test is not the four names — it is that the four names cannot be
   * silently incomplete, which is exactly what the two literal arrays it replaced were.
   *
   * The check that the two *rules* agree lives in `apps/web`, bound to `decideRsvp`,
   * because this package cannot import the server.
   */
  const expected: Record<(typeof MATCH_STATUS)[number], boolean> = {
    draft: false,
    filling: true,
    locked: true,
    at_risk: true,
    live: true,
    completed: false,
    settled: false,
    cancelled: false,
  };

  it.each(MATCH_STATUS)("answers for %s", (status) => {
    expect(acceptsMatchActions(status)).toBe(expected[status]);
  });

  it("keeps live open, which is the status this rule exists to get right", () => {
    expect(acceptsMatchActions("live")).toBe(true);
  });

  it("covers every status in the domain vocabulary, not a subset", () => {
    expect(ALL_MATCH_STATUSES).toEqual(MATCH_STATUS);
    expect(Object.keys(expected).sort()).toEqual([...MATCH_STATUS].sort());
  });
});
