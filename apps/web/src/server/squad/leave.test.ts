import { describe, expect, it } from "vitest";

import { squadHostCandidates, squadLeaveCancellationReason } from "./leave";
import type { HostCandidate } from "../match/host";

const candidate = (over: Partial<HostCandidate> & { userId: string | null }): HostCandidate => ({
  rsvp: "in",
  isVerified: true,
  rsvpAt: new Date("2026-08-16T12:00:00.000Z"),
  checkedInAt: null,
  ...over,
});

/**
 * The squad filter, which is the constraint `transferHostLocked` cannot express.
 *
 * That helper answers "who is the most reliable confirmed player on this match" — correct
 * for a host dropping out, and not sufficient here: a squad leave must not hand the match to
 * somebody outside the squad, who could neither discover it nor be removed from it by the
 * members.
 */
describe("squadHostCandidates", () => {
  it("keeps only players who are still in the squad", () => {
    const kept = squadHostCandidates(
      [candidate({ userId: "member" }), candidate({ userId: "outsider" })],
      ["member"],
    );

    expect(kept.map((entry) => entry.userId)).toEqual(["member"]);
  });

  /**
   * This function excludes the leaver only because they are absent from the list it is given.
   *
   * **It is not the only thing standing between a leaver and their own match**, and saying so
   * matters: `eligibleHostCandidates` inside `transferHostLocked` independently drops the
   * current host, which a mutation proved — moving the membership read before the delete
   * changes no test. Two guards, and this test covers this one.
   */
  it("excludes the leaver, because they are no longer a member", () => {
    const kept = squadHostCandidates(
      [candidate({ userId: "leaver" }), candidate({ userId: "stayer" })],
      ["stayer"],
    );

    expect(kept.map((entry) => entry.userId)).toEqual(["stayer"]);
  });

  /**
   * A guest or host-added row has no account, so it cannot host: hosting is an account-level
   * responsibility and `matches.host_id` references `users`.
   */
  it("drops accountless players, who cannot hold a match", () => {
    const kept = squadHostCandidates(
      [candidate({ userId: null }), candidate({ userId: "member" })],
      ["member"],
    );

    expect(kept.map((entry) => entry.userId)).toEqual(["member"]);
  });

  it("returns nobody when the squad is empty after the leave", () => {
    expect(squadHostCandidates([candidate({ userId: "leaver" })], [])).toEqual([]);
  });

  /**
   * Reliability and confirmation are `transferHostLocked`'s job, not this one's. Asserted so
   * nobody adds a second copy of that rule here — the duplication CN-16 tracks, and the drift
   * CV-33 and CV-34 both were.
   */
  it("does not filter on rsvp, which is the transfer helper's rule and not this one's", () => {
    const kept = squadHostCandidates(
      [candidate({ userId: "out", rsvp: "out" }), candidate({ userId: "in" })],
      ["out", "in"],
    );

    expect(kept.map((entry) => entry.userId)).toEqual(["out", "in"]);
  });
});

describe("squadLeaveCancellationReason", () => {
  it("explains itself to somebody who did nothing wrong", () => {
    const reason = squadLeaveCancellationReason();

    // The people affected did not leave and did not choose this. The brief requires a
    // human-readable reason rather than a bare status change for exactly that reason.
    expect(reason).toMatch(/host left the squad/i);
    expect(reason).not.toMatch(/squad_leave|null|undefined/);
  });
});
