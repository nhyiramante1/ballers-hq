import { ALL_MATCH_STATUSES } from "@campus-ball/shared/match-rules";
import { describe, expect, it } from "vitest";

import { canVouchAttendance, decideVouch } from "./attendance";

/**
 * The control and the server, asked the same question about the same player.
 *
 * **CV-33 and CV-34 were both a screen keeping its own copy of a server rule**, drifting in
 * opposite directions — one offering a control the server refused, the other hiding one it
 * allowed. Both survived review because each was tested against a literal list that could
 * only restate the implementation beside it.
 *
 * So this is an agreement. `canVouchForPlayer` lives in `packages/shared` precisely so it can
 * exist: mobile cannot import `apps/web/src/server`, but `apps/web` can import both sides.
 */
const serverAllows = (args: Parameters<typeof canVouchAttendance>[0]): boolean => {
  try {
    return decideVouch(args) === "vouch";
  } catch {
    return false;
  }
};

const base = {
  isHost: false,
  isSelf: false,
  isTeammate: true,
  reporterAttended: true,
  hasVerifiedCheckIn: true,
  subjectAttendance: "no_show" as const,
};

describe("server-stated vouch capability agrees with decideVouch", () => {
  it.each(ALL_MATCH_STATUSES)("agrees on a %s match", (status) => {
    const args = { ...base, status };

    expect(canVouchAttendance(args)).toBe(serverAllows(args));
  });

  it.each(["unknown", "present", "late", "no_show"] as const)(
    "agrees when the subject is marked %s",
    (subjectAttendance) => {
      const args = { ...base, status: "completed" as const, subjectAttendance };

      expect(canVouchAttendance(args)).toBe(serverAllows(args));
    },
  );

  /**
   * The standing rules, which a status-only agreement would miss entirely: vouching for
   * yourself is asserting the thing that was doubted, and somebody who did not check in has
   * no more standing than the record already has.
   */
  it.each([
    { label: "for yourself", over: { isSelf: true } },
    { label: "for an opponent", over: { isTeammate: false } },
    { label: "without taking part", over: { reporterAttended: false } },
    { label: "after taking part", over: { reporterAttended: true } },
    { label: "without a verified root check-in", over: { hasVerifiedCheckIn: false } },
    { label: "as a host who did not play", over: { isHost: true, reporterAttended: false } },
    { label: "as a host with no verified check-in", over: { isHost: true, hasVerifiedCheckIn: false } },
    { label: "as a host for the other side", over: { isHost: true, isTeammate: false } },
    { label: "as a host for themselves", over: { isHost: true, isSelf: true } },
  ])("agrees about standing $label", ({ over }) => {
    const args = { ...base, status: "completed" as const, ...over };

    expect(canVouchAttendance(args)).toBe(serverAllows(args));
  });
});
