import { ALL_MATCH_STATUSES, acceptsMatchActions } from "@campus-ball/shared/match-rules";
import { describe, expect, it } from "vitest";

import { decideAddPlayer, normalizeHostAddedName } from "./add-player";
import { ApiError } from "../errors";

const decide = (over: Partial<Parameters<typeof decideAddPlayer>[0]> = {}) =>
  decideAddPlayer({ isHost: true, status: "filling", isFull: false, ...over });

function codeOf(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    if (error instanceof ApiError) return error.code;
    throw error;
  }
  throw new Error("expected a refusal, got none");
}

describe("decideAddPlayer", () => {
  it("moderates and trims the host-entered guest identity before any write", () => {
    expect(normalizeHostAddedName("  Alex  ")).toBe("Alex");
    expect(normalizeHostAddedName(undefined)).toBeNull();
    expect(() => normalizeHostAddedName("sh1t club")).toThrowError(
      expect.objectContaining({ code: "validation_failed" }),
    );
  });

  it("adds as in when there is room", () => {
    expect(decide()).toEqual({ rsvp: "in" });
  });

  /**
   * Not a refusal. The host still records the intent, `countsAsConfirmed` keeps a waitlisted
   * row out of the count so the cap holds, and the person is promoted when a place frees.
   * Mirrors `decideRsvp` rather than inventing a second rule for capacity — and it is the
   * one behaviour here the owner has not explicitly decided, flagged on the board.
   */
  it("waitlists rather than refusing when the match is full", () => {
    expect(decide({ isFull: true })).toEqual({ rsvp: "waitlist" });
  });

  it("refuses anyone who is not the host", () => {
    expect(codeOf(() => decide({ isHost: false }))).toBe("forbidden");
  });

  /**
   * The host check runs before everything else on purpose: a non-host probing a cancelled
   * match should not learn it was cancelled rather than merely closed.
   */
  it("refuses a non-host before it considers the status", () => {
    expect(codeOf(() => decide({ isHost: false, status: "cancelled" }))).toBe("forbidden");
  });

  it("gives a cancelled match its own code rather than a generic closure", () => {
    expect(codeOf(() => decide({ status: "cancelled" }))).toBe("match_cancelled");
  });

  /**
   * Agreement with the shared rule rather than a second list of statuses.
   *
   * A list here could only restate what `decideAddPlayer` already believes — the defect
   * CV-25 and CV-27 both paid for, and the one CV-34 fixed by binding to `decideRsvp`
   * instead. This fails the moment the two disagree, in either direction, including for a
   * status added later.
   */
  it.each(ALL_MATCH_STATUSES)("agrees with the shared status rule about a %s match", (status) => {
    const accepted = (() => {
      try {
        decide({ status });
        return true;
      } catch (error) {
        if (error instanceof ApiError) return false;
        throw error;
      }
    })();

    expect(accepted).toBe(acceptsMatchActions(status));
  });

  /**
   * `live` is the case that agreement protects, and it is worth pinning on its own: a host
   * standing on the pitch as somebody turns up is exactly when this gets used, and it is the
   * status CV-34 found closed on one surface while open on another.
   */
  it("still allows adding once the match is live", () => {
    expect(decide({ status: "live" })).toEqual({ rsvp: "in" });
  });

  it("still waitlists a full live match rather than refusing it", () => {
    expect(decide({ status: "live", isFull: true })).toEqual({ rsvp: "waitlist" });
  });
});
