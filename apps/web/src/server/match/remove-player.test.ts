import { ALL_MATCH_STATUSES, acceptsMatchActions } from "@campus-ball/shared/match-rules";
import { PLAYER_SOURCE } from "@campus-ball/shared";
import { describe, expect, it } from "vitest";

import { decideRemovePlayer } from "./remove-player";
import { ApiError } from "../errors";

const decide = (over: Partial<Parameters<typeof decideRemovePlayer>[0]> = {}) =>
  decideRemovePlayer({ isHost: true, status: "filling", source: "host_added", ...over });

function codeOf(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    if (error instanceof ApiError) return error.code;
    throw error;
  }
  return "allowed";
}

describe("decideRemovePlayer", () => {
  it("allows the host to remove a player they added", () => {
    expect(codeOf(() => decide())).toBe("allowed");
  });

  /**
   * The scoping is the safety of the route rather than a detail of it. A handler that
   * removes any roster row would let a host silently drop a member who had answered, with
   * nothing telling them — a far larger authority than the one approved.
   *
   * Written over the whole `PLAYER_SOURCE` vocabulary rather than the two sources that exist
   * today, so a source added later is refused by default instead of being quietly removable.
   */
  it.each(PLAYER_SOURCE.filter((source) => source !== "host_added"))(
    "refuses to remove a %s player through this route",
    (source) => {
      expect(codeOf(() => decide({ source }))).toBe("forbidden");
    },
  );

  it("says not_found when the player is not on this match", () => {
    expect(codeOf(() => decide({ source: null }))).toBe("not_found");
  });

  it("refuses anyone who is not the host", () => {
    expect(codeOf(() => decide({ isHost: false }))).toBe("forbidden");
  });

  /**
   * Host before source, deliberately: a non-host probing ids should not be able to learn
   * which of them are host-added rows by reading the difference in the refusal.
   */
  it("refuses a non-host before it considers the source", () => {
    expect(codeOf(() => decide({ isHost: false, source: "app" }))).toBe("forbidden");
  });

  it("gives a cancelled match its own code", () => {
    expect(codeOf(() => decide({ status: "cancelled" }))).toBe("match_cancelled");
  });

  /**
   * Agreement with the shared status rule rather than a second list, for the reason CV-34
   * and CV-25 both paid for: a list restates whatever the implementation beside it already
   * believes, and fails to notice when the rule underneath moves.
   */
  it.each(ALL_MATCH_STATUSES)("agrees with the shared status rule on a %s match", (status) => {
    const allowed = codeOf(() => decide({ status })) === "allowed";

    expect(allowed).toBe(acceptsMatchActions(status));
  });

  /**
   * Removal stays open while a match is live, matching every other action: a host who wrote
   * somebody down by mistake finds out at the pitch, not before it.
   */
  it("still allows removal once the match is live", () => {
    expect(codeOf(() => decide({ status: "live" }))).toBe("allowed");
  });

  /**
   * And closes once it is over, because attendance and no-shows are derived from the roster.
   * Removing a row afterwards would rewrite what happened rather than correct a mistake.
   */
  it.each(["completed", "settled"] as const)("refuses on a %s match, so history is not edited", (status) => {
    expect(codeOf(() => decide({ status }))).toBe("rsvp_closed");
  });
});
