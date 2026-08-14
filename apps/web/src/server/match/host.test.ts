import { describe, expect, it } from "vitest";
import {
  chooseHostCandidate,
  chooseTransferTarget,
  eligibleHostCandidates,
  shouldTransferAtAttendanceClose,
  type HostCandidate,
} from "./host";

const base = new Date("2026-08-15T18:00:00Z");
const candidate = (userId: string | null, overrides: Partial<HostCandidate> = {}): HostCandidate => ({
  userId,
  rsvp: "in",
  isVerified: true,
  rsvpAt: base,
  checkedInAt: base,
  ...overrides,
});

describe("attendance-close host continuity", () => {
  it("keeps a replacement host who checked in even if they joined after the first lock", () => {
    expect(shouldTransferAtAttendanceClose({
      wasMarked: false, wasEverConfirmed: false, isCurrentlyConfirmed: true, checkedIn: true,
    })).toBe(false);
  });

  it("transfers a silent confirmed host and a host who was never confirmed", () => {
    expect(shouldTransferAtAttendanceClose({
      wasMarked: false, wasEverConfirmed: true, isCurrentlyConfirmed: true, checkedIn: false,
    })).toBe(true);
    expect(shouldTransferAtAttendanceClose({
      wasMarked: false, wasEverConfirmed: false, isCurrentlyConfirmed: false, checkedIn: false,
    })).toBe(true);
  });

  it("does not re-transfer an early honest dropout when no replacement existed", () => {
    expect(shouldTransferAtAttendanceClose({
      wasMarked: false, wasEverConfirmed: true, isCurrentlyConfirmed: false, checkedIn: false,
    })).toBe(false);
  });
});

describe("host candidates", () => {
  it("excludes the old host, guests, unverified, out, waitlisted, and absent candidates", () => {
    const eligible = eligibleHostCandidates([
      candidate("old"),
      candidate(null),
      candidate("unverified", { isVerified: false }),
      candidate("out", { rsvp: "out" }),
      candidate("waiting", { rsvp: "waitlist" }),
      candidate("absent", { checkedInAt: null }),
      candidate("present"),
    ], "old", true, true);
    expect(eligible.map((entry) => entry.userId)).toEqual(["present"]);
  });

  it("allows any checked-in verified player for an end-of-match rescue", () => {
    expect(eligibleHostCandidates([
      candidate("checked-out", { rsvp: "out" }),
      candidate("not-there", { checkedInAt: null }),
    ], "old", false, true).map((entry) => entry.userId)).toEqual(["checked-out"]);
  });

  it("chooses the most reliable player, then earliest RSVP, then stable id", () => {
    const candidates = [
      candidate("lower", { rsvpAt: new Date(base.getTime() - 10) }),
      candidate("later"),
      candidate("earlier", { rsvpAt: new Date(base.getTime() - 1) }),
    ];
    expect(chooseHostCandidate(candidates, new Map([
      ["lower", 0.7], ["later", 0.9], ["earlier", 0.9],
    ]))).toBe("earlier");
    expect(chooseHostCandidate([candidate("b"), candidate("a")], new Map())).toBe("a");
  });

  it("leaves ownership unchanged when nobody qualifies", () => {
    expect(chooseHostCandidate([], new Map())).toBeNull();
  });

  it("honours a valid nominee and falls back safely if the nominee stopped qualifying", () => {
    const candidates = [candidate("reliable"), candidate("nominee")];
    const rates = new Map([["reliable", 0.95], ["nominee", 0.7]]);
    expect(chooseTransferTarget(candidates, rates, "nominee")).toBe("nominee");
    expect(chooseTransferTarget(candidates, rates, "no-longer-confirmed")).toBe("reliable");
  });
});
