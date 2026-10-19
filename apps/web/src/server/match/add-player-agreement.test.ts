import { MATCH_STATUS, PLAYER_SOURCE, type PlayerSource } from "@campus-ball/shared";
import { addPlayerAvailability, canRemovePlayer } from "@campus-ball/shared/match-rules";
import { describe, expect, it } from "vitest";

import { decideAddPlayer } from "./add-player";
import { decideRemovePlayer } from "./remove-player";

/**
 * The control and the server, asked the same question about the same match.
 *
 * **This file exists because a screen keeping its own copy of a server rule is how CV-33 and
 * CV-34 both happened**, in opposite directions: one offered a control the server refused,
 * the other hid one the server allowed. Both survived review, because each was tested
 * against a literal list that could only ever restate what the implementation beside it
 * already believed.
 *
 * So this is an agreement rather than a list. It fails the moment the two disagree, in
 * either direction, and iterating `MATCH_STATUS` means a status added to the domain arrives
 * here without anybody remembering to widen an array.
 *
 * `addPlayerAvailability` lives in `packages/shared` precisely so this test can exist:
 * mobile cannot import `apps/web/src/server`, but `apps/web` can import both sides.
 */
const allows = (status: (typeof MATCH_STATUS)[number], isHost: boolean, isFull: boolean, squadMatch = false) => {
  try {
    return decideAddPlayer({ isHost, status, isFull, usesWaitlist: squadMatch });
  } catch {
    return null;
  }
};

describe("addPlayerAvailability agrees with decideAddPlayer", () => {
  it.each([false, true])("agrees on the post-full-time attendance window (open=%s)", attendanceOpen => {
    const control = addPlayerAvailability({ status: "completed", isHost: true, maxPlayers: null, confirmed: 0, attendanceOpen });
    if (attendanceOpen) {
      expect(decideAddPlayer({ status: "completed", isHost: true, isFull: false, attendanceOpen })).toEqual({ rsvp: "in" });
      expect(control).not.toBeNull();
    } else {
      expect(() => decideAddPlayer({ status: "completed", isHost: true, isFull: false, attendanceOpen })).toThrow();
      expect(control).toBeNull();
    }
  });

  it.each(MATCH_STATUS)("shows the control on a %s match exactly when the server allows it", (status) => {
    const control = addPlayerAvailability({ status, isHost: true, maxPlayers: null, confirmed: 0 });

    expect(control !== null).toBe(allows(status, true, false) !== null);
  });

  /**
   * The non-host case is checked against the server too rather than assumed, because
   * `decideAddPlayer` refuses a non-host *before* it looks at status — so a rule that only
   * mirrored the status half would agree on every status while still being wrong for
   * everybody who is not the host.
   */
  it.each(MATCH_STATUS)("hides the control from a non-host on a %s match, as the server does", (status) => {
    expect(addPlayerAvailability({ status, isHost: false, maxPlayers: null, confirmed: 0 })).toBeNull();
    expect(allows(status, false, false)).toBeNull();
  });

  /**
   * The second dimension, and the one a status-only agreement would miss entirely.
   * `decideAddPlayer` confirms rather than refusing when full, so the control must stay
   * visible *and* must say what will happen. Asserting the prediction against the server's
   * own `rsvp` keeps the two from drifting apart on capacity.
   */
  it.each(MATCH_STATUS)("predicts the resulting rsvp on a full %s match", (status) => {
    const control = addPlayerAvailability({ status, isHost: true, maxPlayers: 10, confirmed: 10 });
    const server = allows(status, true, true, false);

    if (server === null) {
      expect(control).toBeNull();
      return;
    }
    expect(control).not.toBeNull();
    expect(control?.willWaitlist).toBe(server.rsvp === "waitlist");
    expect(control?.willBench).toBe(server.rsvp === "in");
  });

  it.each(MATCH_STATUS)("predicts the squad bench on a full %s match", (status) => {
    const control = addPlayerAvailability({
      status, isHost: true, maxPlayers: 10, confirmed: 10, usesWaitlist: true,
    });
    const server = allows(status, true, true, true);
    if (server === null) return expect(control).toBeNull();
    expect(control).toEqual({ willWaitlist: false, willBench: server.rsvp === "in" });
  });

  it.each(MATCH_STATUS)("predicts the resulting rsvp on a %s match with room", (status) => {
    const control = addPlayerAvailability({ status, isHost: true, maxPlayers: 10, confirmed: 3 });
    const server = allows(status, true, false);

    if (server === null) {
      expect(control).toBeNull();
      return;
    }
    expect(control?.willWaitlist).toBe(server.rsvp === "waitlist");
  });

  it("treats an absent cap as never full, which is what the server does", () => {
    expect(
      addPlayerAvailability({ status: "filling", isHost: true, maxPlayers: null, confirmed: 99 }),
    ).toEqual({ willWaitlist: false, willBench: false });
  });
});

/**
 * The remove control and its server rule, over every status and every player source.
 *
 * Two dimensions rather than one, because `decideRemovePlayer` refuses on *both* and a rule
 * mirroring only the status half would agree on every status while still offering a button
 * that deletes a squad member.
 */
describe("canRemovePlayer agrees with decideRemovePlayer", () => {
  const serverAllows = (status: (typeof MATCH_STATUS)[number], isHost: boolean, source: PlayerSource) => {
    try {
      decideRemovePlayer({ isHost, status, source });
      return true;
    } catch {
      return false;
    }
  };

  it.each(MATCH_STATUS)("agrees about a host_added row on a %s match", (status) => {
    expect(canRemovePlayer({ status, isHost: true, source: "host_added" }))
      .toBe(serverAllows(status, true, "host_added"));
  });

  it.each(PLAYER_SOURCE)("agrees about a %s row, which is the safety of the control", (source) => {
    expect(canRemovePlayer({ status: "filling", isHost: true, source }))
      .toBe(serverAllows("filling", true, source));
  });

  it.each(MATCH_STATUS)("never offers removal to a non-host on a %s match", (status) => {
    expect(canRemovePlayer({ status, isHost: false, source: "host_added" })).toBe(false);
    expect(serverAllows(status, false, "host_added")).toBe(false);
  });
});
