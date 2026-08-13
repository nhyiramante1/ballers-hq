import { describe, expect, it } from "vitest";
import type { MatchStatus } from "@campus-ball/shared";
import {
  assertGuestTapInAllowed,
  assertUniqueGuestTapIn,
  decideGuestApproval,
  normalizeSnapHandle,
  planShadowClaim,
} from "./guest";

describe("normalizeSnapHandle", () => {
  it("stores a canonical handle without whitespace, @ prefixes, or case differences", () => {
    expect(normalizeSnapHandle("  @@CampusKeeper  ")).toBe("campuskeeper");
  });

  it("does not strip @ characters from the middle of a handle", () => {
    expect(normalizeSnapHandle("campus@keeper")).toBe("campus@keeper");
  });
});

describe("guest tap-in guards", () => {
  it.each(["draft", "cancelled", "completed", "settled"] satisfies MatchStatus[])(
    "rejects %s matches",
    (status) => {
      expect(() => assertGuestTapInAllowed(status)).toThrowError(
        expect.objectContaining({ code: "not_found" }),
      );
    },
  );

  it.each(["filling", "locked", "at_risk", "live"] satisfies MatchStatus[])(
    "accepts %s matches",
    (status) => {
      expect(() => assertGuestTapInAllowed(status)).not.toThrow();
    },
  );

  it("rate-limits a canonical handle already present on the match", () => {
    expect(() => assertUniqueGuestTapIn(true)).toThrowError(
      expect.objectContaining({ code: "rate_limited" }),
    );
    expect(() => assertUniqueGuestTapIn(false)).not.toThrow();
  });
});

describe("guest approval decisions", () => {
  const pending = { isVerified: false };

  it("enforces host-only approval", () => {
    expect(() => decideGuestApproval({
      isHost: false,
      status: "filling",
      guest: pending,
      isFull: false,
    })).toThrowError(expect.objectContaining({ code: "forbidden" }));
  });

  it("returns without writing when the guest is already verified", () => {
    expect(decideGuestApproval({
      isHost: true,
      status: "filling",
      guest: { isVerified: true },
      isFull: true,
    })).toBe("already_approved");
  });

  it("rejects a new approval when the match is full", () => {
    expect(() => decideGuestApproval({
      isHost: true,
      status: "filling",
      guest: pending,
      isFull: true,
    })).toThrowError(expect.objectContaining({ code: "match_full" }));
  });

  it.each([
    ["cancelled", "match_cancelled"],
    ["completed", "rsvp_closed"],
    ["settled", "rsvp_closed"],
  ] as const)("rejects approval for a %s match", (status, code) => {
    expect(() => decideGuestApproval({
      isHost: true,
      status,
      guest: pending,
      isFull: false,
    })).toThrowError(expect.objectContaining({ code }));
  });
});

describe("shadow claim planning", () => {
  const now = new Date("2026-08-13T12:00:00.000Z");

  it("folds a shadow into an existing member and schedules the shadow for deletion", () => {
    const plan = planShadowClaim(
      { id: "shadow", isVerified: true, checkedInAt: now, attendance: "late" },
      { id: "member", isVerified: false, checkedInAt: null, attendance: "unknown" },
      "user-id",
      now,
    );
    expect(plan).toEqual({
      kind: "merge",
      memberId: "member",
      shadowId: "shadow",
      patch: { isVerified: true, checkedInAt: now, attendance: "late", updatedAt: now },
    });
  });

  it("attaches an unmatched shadow without changing its web-guest origin", () => {
    expect(planShadowClaim(
      { id: "shadow", isVerified: false, checkedInAt: null, attendance: "unknown" },
      undefined,
      "user-id",
      now,
    )).toEqual({
      kind: "attach",
      shadowId: "shadow",
      patch: { userId: "user-id", updatedAt: now },
    });
  });
});
