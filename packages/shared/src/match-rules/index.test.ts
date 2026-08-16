import { describe, expect, it } from "vitest";

import { MATCH_STATUS, RSVP } from "../types";
import { ALL_MATCH_STATUSES, acceptsMatchActions, rsvpBadge } from "./index";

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

describe("rsvpBadge", () => {
  /**
   * Exhaustive over the domain vocabulary plus `null`, so an RSVP state added to `RSVP`
   * arrives here without anybody remembering. A missing case would render an empty badge —
   * worse than no badge, because it looks like a state rather than a gap.
   */
  it.each([...RSVP, null] as const)("gives %s a label and a tone", (rsvp) => {
    const badge = rsvpBadge(rsvp);
    expect(badge.label.length).toBeGreaterThan(0);
    expect(badge.tone.length).toBeGreaterThan(0);
  });

  /**
   * The ladder's load-bearing claims, as assertions rather than as a docblock.
   */
  it("nudges exactly one state, and it is the unanswered one", () => {
    const nudging = [...RSVP, null].filter((rsvp) => rsvpBadge(rsvp).nudge);
    expect(nudging).toEqual([null]);
  });

  it("never gives a waitlisted viewer the same tone as somebody who is in", () => {
    // They hold no place. Sharing `in`'s tone would claim one for them, which is the
    // manufactured confidence this product exists to remove.
    expect(rsvpBadge("waitlist").tone).not.toBe(rsvpBadge("in").tone);
  });

  it("gives every state a distinct tone, so the ladder has five rungs and not three", () => {
    const tones = [...RSVP, null].map((rsvp) => rsvpBadge(rsvp).tone);
    expect(new Set(tones).size).toBe(tones.length);
  });
});
