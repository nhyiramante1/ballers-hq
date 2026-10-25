import { describe, expect, it } from "vitest";
import { everyoneSubmitted } from "../rating/participants";
import { ratingPromptCopy, ratingPromptId } from "./rating-prompts";

describe("rating prompt policy", () => {
  it("uses stable UUID claims, separately per player, match and occasion", () => {
    const id = ratingPromptId("match", "player", "rate_now");
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(ratingPromptId("match", "player", "rate_now")).toBe(id);
    expect(new Set([id, ratingPromptId("other", "player", "rate_now"),
      ratingPromptId("match", "other", "rate_now"), ratingPromptId("match", "player", "rate_reminder"), ratingPromptId("match", "player", "rate_followup")]).size).toBe(5);
  });
  it("requires a nonempty quorum and one submission from every played account", () => {
    expect(everyoneSubmitted([], new Set())).toBe(false);
    expect(everyoneSubmitted(["a", "b"], new Set(["a"]))).toBe(false);
    expect(everyoneSubmitted(["a", "b"], new Set(["a", "b", "spectator"]))).toBe(true);
  });
  it("names the match, and formats the reveal in the squad timezone without scores or raters", () => {
    const at = new Date("2026-10-15T22:00:00Z");
    expect(ratingPromptCopy("rate_now", "Wednesday ball", at, "UTC").body).toBe("Rate the players from Wednesday ball");
    expect(ratingPromptCopy("rate_followup", "Wednesday ball", at, "America/Detroit"))
      .toEqual({ title: "Still time to rate", body: "Rate the players from Wednesday ball before ratings reveal at 6:00 PM." });
    expect(ratingPromptCopy("rate_reminder", "Wednesday ball", at, "America/Detroit").body)
      .toBe("Ratings reveal at 6:00 PM. Your teammates are waiting on yours.");
  });
});
