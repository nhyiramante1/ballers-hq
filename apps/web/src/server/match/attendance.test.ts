import { describe, expect, it } from "vitest";
import { dropOutCutoff } from "@campus-ball/shared/reminders";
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
    const kickoffAt = new Date("2026-08-15T20:00:00Z");
    expect(selectNoShowCandidates(["absent", "checked", "late-change"], [
      {
        id: "absent", userId: "u1", rsvp: "in", checkedInAt: null,
        attendance: "unknown", lastRsvpOutAt: null,
      },
      {
        id: "checked", userId: "u2", rsvp: "in", checkedInAt,
        attendance: "present", lastRsvpOutAt: null,
      },
      {
        id: "late-change", userId: "u3", rsvp: "conditional", checkedInAt: null,
        attendance: "present", lastRsvpOutAt: null,
      },
      {
        id: "joined-later", userId: "u4", rsvp: "in", checkedInAt: null,
        attendance: "unknown", lastRsvpOutAt: null,
      },
    ], kickoffAt)).toEqual(["absent"]);
  });

  it("forgives an out RSVP before reconfirm and marks one at the boundary or later", () => {
    const kickoffAt = new Date("2026-08-15T20:00:00Z");
    const reconfirmAt = dropOutCutoff(kickoffAt);
    const player = {
      userId: "user", rsvp: "out" as const, checkedInAt: null,
      attendance: "unknown" as const,
    };
    expect(selectNoShowCandidates(["early", "boundary", "late", "missing", "waitlisted"], [
      { ...player, id: "early", lastRsvpOutAt: new Date(reconfirmAt.getTime() - 1) },
      { ...player, id: "boundary", lastRsvpOutAt: reconfirmAt },
      { ...player, id: "late", lastRsvpOutAt: new Date(reconfirmAt.getTime() + 1) },
      { ...player, id: "missing", lastRsvpOutAt: null },
      { ...player, id: "waitlisted", rsvp: "waitlist", lastRsvpOutAt: null },
    ], kickoffAt)).toEqual(["boundary", "late", "missing"]);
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
