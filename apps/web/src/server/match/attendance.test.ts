import { describe, expect, it } from "vitest";
import {
  decideVouch,
  lockedSnapshotPlayerIds,
  lockSnapshotPayload,
  resolvedSnapshotPlayerIds,
  selectNoShowCandidates,
} from "./attendance";

describe("lock attendance snapshot", () => {
  it("round-trips the exact confirmed roster", () => {
    expect(lockedSnapshotPlayerIds(lockSnapshotPayload(["one", "two"]))).toEqual(["one", "two"]);
  });

  it.each([null, {}, { confirmedPlayerIds: ["one", 2] }])("rejects malformed legacy payloads", (payload) => {
    expect(lockedSnapshotPlayerIds(payload)).toBeNull();
  });

  it("marks only snapshotted players who never checked in", () => {
    const checkedInAt = new Date("2026-08-15T20:00:00Z");
    expect(selectNoShowCandidates(["absent", "checked", "late-change"], [
      { id: "absent", userId: "u1", checkedInAt: null, attendance: "unknown" },
      { id: "checked", userId: "u2", checkedInAt, attendance: "present" },
      { id: "late-change", userId: "u3", checkedInAt: null, attendance: "present" },
      { id: "joined-later", userId: "u4", checkedInAt: null, attendance: "unknown" },
    ])).toEqual(["absent"]);
  });

  it("follows a snapshotted guest into the surviving member row after a merge", () => {
    expect(resolvedSnapshotPlayerIds(["shadow", "other"], [
      { shadowPlayerId: "shadow", resolvedPlayerId: "member" },
    ])).toEqual(["member", "other"]);
    expect(resolvedSnapshotPlayerIds(["shadow", "member"], [
      { shadowPlayerId: "shadow", resolvedPlayerId: "member" },
    ])).toEqual(["member"]);
  });
});

describe("attendance vouch guard", () => {
  it("allows the host or a checked-in player to forgive a no-show", () => {
    expect(decideVouch({
      status: "completed", isHost: true, isSelf: false,
      reporterCheckedIn: false, subjectAttendance: "no_show",
    })).toBe("vouch");
    expect(decideVouch({
      status: "completed", isHost: false, isSelf: false,
      reporterCheckedIn: true, subjectAttendance: "no_show",
    })).toBe("vouch");
  });

  it("never allows self-vouching", () => {
    expect(() => decideVouch({
      status: "completed", isHost: true, isSelf: true,
      reporterCheckedIn: true, subjectAttendance: "no_show",
    })).toThrowError(expect.objectContaining({ code: "forbidden" }));
  });

  it("rejects spectators and closes when ratings settle", () => {
    expect(() => decideVouch({
      status: "completed", isHost: false, isSelf: false,
      reporterCheckedIn: false, subjectAttendance: "no_show",
    })).toThrowError(expect.objectContaining({ code: "forbidden" }));
    expect(() => decideVouch({
      status: "settled", isHost: true, isSelf: false,
      reporterCheckedIn: false, subjectAttendance: "no_show",
    })).toThrowError(expect.objectContaining({ code: "rsvp_closed" }));
  });

  it.each(["draft", "filling", "locked", "at_risk", "live", "cancelled"] as const)(
    "does not open review while the match is %s",
    (status) => {
      expect(() => decideVouch({
        status, isHost: true, isSelf: false,
        reporterCheckedIn: true, subjectAttendance: "no_show",
      })).toThrowError(expect.objectContaining({ code: "rsvp_closed" }));
    },
  );

  it("is harmless once someone else already resolved the outcome", () => {
    expect(decideVouch({
      status: "completed", isHost: true, isSelf: false,
      reporterCheckedIn: false, subjectAttendance: "present",
    })).toBe("already_resolved");
  });
});
