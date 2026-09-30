import { describe, expect, it } from "vitest";

import { reminderNotification } from "./notify";

describe("state-aware reminder copy", () => {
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
