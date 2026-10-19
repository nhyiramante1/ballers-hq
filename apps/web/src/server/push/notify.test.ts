import { describe, expect, it } from "vitest";
import {
  ARRIVAL_NUDGE_SERIES,
  MATCH_CHECK_IN_NOTIFICATION_CATEGORY,
} from "@campus-ball/shared/reminders";

import { reminderNotification } from "./notify";

describe("state-aware reminder copy", () => {
  it("adds the check-in action category only to the final reminder and the arrival nudges", () => {
    // #273 widened this from the single +10 to the whole series. Derived from
    // ARRIVAL_NUDGE_SERIES rather than relisted, so a seventh nudge is covered on the day it
    // is added instead of on the day someone notices this array is short.
    const categorized = ["final_20m", ...ARRIVAL_NUDGE_SERIES.map((e) => e.kind)] as const;
    for (const kind of categorized) {
      expect(reminderNotification(kind, match, "locked")).toMatchObject({
        categoryIdentifier: MATCH_CHECK_IN_NOTIFICATION_CATEGORY,
      });
    }
    const uncategorized = ["no_answer_5h", "no_answer_short_2h", "reconfirm_2h"] as const;
    for (const kind of uncategorized) {
      expect(reminderNotification(kind, match, "locked")).not.toHaveProperty("categoryIdentifier");
    }
  });
  const match = {
    slug: "phi-chi",
    venueName: "Phi Chi Field",
    kickoffAt: new Date("2026-08-14T20:00:00.000Z"),
    timezone: "America/Detroit",
  };

  it.each([
    ["filling", "Ball has not locked yet"],
    ["locked", "Kickoff in 20 minutes"],
    ["at_risk", "Ball is still at risk"],
  ] as const)("gives final-20m %s matches honest copy", (state, title) => {
    expect(reminderNotification("final_20m", match, state)?.title).toBe(title);
  });

  it("tells every confirmed player to check in while preserving the at-risk warning", () => {
    expect(reminderNotification("final_20m", match, "locked")?.body).toMatch(/check in/i);
    expect(reminderNotification("final_20m", match, "filling")?.body).toMatch(/check in/i);
    expect(reminderNotification("final_20m", match, "at_risk")?.body).toMatch(/at risk|no longer confirmed/i);
    expect(reminderNotification("final_20m", match, "at_risk")?.body).toMatch(/check in/i);
  });

  /**
   * **This replaces owner-approved copy, and that is the point of #273 rather than an oversight.**
   *
   * The old line was "You're at the pitch? / Check in at Phi Chi Field so your match counts."
   * — written when the +10 existed to prompt a check-in from somebody already standing there.
   * #273 changes the job: kickoff was 5 PM, people arrived long after it, and the squad was
   * ringing round asking where they were. So the +10 is now the first of six asks, and the owner
   * supplied the new register ("7 are already at {venue}. On your way?").
   *
   * **The person who *is* at the pitch and simply has not tapped is still served**, by the
   * actions rather than the sentence: "I'm here" is the first button on the category. That is
   * the one thing the old copy did better, and it is why the buttons matter more than the words.
   */
  it("asks the first arrival nudge as a question, with the venue and the arrived count", () => {
    expect(reminderNotification("checkin_nudge", { ...match, arrived: 7 }, "live")).toMatchObject({
      title: "Kicked off 10 min ago",
      body: "7 are already at Phi Chi Field. On your way?",
      slug: "phi-chi",
    });
  });

  it("gives each nudge in the series its own minute count and its own line", () => {
    const bodies = ARRIVAL_NUDGE_SERIES.map((entry) =>
      reminderNotification(entry.kind, { ...match, arrived: 7 }, "live")!);
    expect(bodies.map((push) => push.title)).toEqual([
      "Kicked off 10 min ago", "Kicked off 15 min ago", "Kicked off 20 min ago",
      "Kicked off 30 min ago", "Kicked off 40 min ago", "Kicked off 50 min ago",
    ]);
    expect(new Set(bodies.map((push) => push.body)).size).toBe(ARRIVAL_NUDGE_SERIES.length);
  });

  it("carries the check-in category on every nudge, so the answer buttons appear", () => {
    // Without the category iOS shows a bare notification and all three answers are lost.
    for (const entry of ARRIVAL_NUDGE_SERIES) {
      expect(reminderNotification(entry.kind, match, "live")?.categoryIdentifier)
        .toBe(MATCH_CHECK_IN_NOTIFICATION_CATEGORY);
    }
  });

  it("says nobody is here yet rather than inventing a number", () => {
    // `arrived` is optional on MatchFacts; zero is a truthful answer and must not read as a bug.
    expect(reminderNotification("checkin_nudge", match, "live")?.body)
      .toBe("0 are already at Phi Chi Field. On your way?");
  });

  it.each([
    ["filling", "Ball is still filling"],
    ["locked", "Ball is on in 2 hours"],
    ["at_risk", "Ball is at risk"],
  ] as const)("gives two-hour %s matches distinct copy", (state, title) => {
    expect(reminderNotification("reconfirm_2h", match, state)?.title).toBe(title);
  });
});
