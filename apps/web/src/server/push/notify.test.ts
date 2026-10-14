import { describe, expect, it } from "vitest";
import { MATCH_CHECK_IN_NOTIFICATION_CATEGORY } from "@campus-ball/shared/reminders";

import { reminderNotification } from "./notify";

describe("state-aware reminder copy", () => {
  it("adds the check-in action category only to the final reminder and check-in nudge", () => {
    const categorized = ["final_20m", "checkin_nudge"] as const;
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

  it("uses the owner-approved check-in nudge copy", () => {
    expect(reminderNotification("checkin_nudge", match, "live")).toMatchObject({
      title: "You're at the pitch?",
      body: "Check in at Phi Chi Field so your match counts.",
      slug: "phi-chi",
    });
  });

  it.each([
    ["filling", "Ball is still filling"],
    ["locked", "Ball is on in 2 hours"],
    ["at_risk", "Ball is at risk"],
  ] as const)("gives two-hour %s matches distinct copy", (state, title) => {
    expect(reminderNotification("reconfirm_2h", match, state)?.title).toBe(title);
  });
});
