import { describe, expect, it } from "vitest";
import { RSVP, type MatchStatus } from "@campus-ball/shared";
import {
  assertGuestTapInAllowed,
  assertProfileUpdateCount,
  assertUniqueGuestTapIn,
  decideGuestApproval,
  decideGuestRejection,
  assertPendingGuestCapacity,
  assertPublicMatchWritable,
  isPublicRosterPlayer,
  normalizeGuestName,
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
  it("keeps the public demo read-only so real guests cannot enter fabricated history", () => {
    expect(() => assertPublicMatchWritable("match-on")).toThrowError(
      expect.objectContaining({ code: "rsvp_closed" }),
    );
    expect(() => assertPublicMatchWritable("real-match")).not.toThrow();
  });
  it("rejects a name that becomes too short after trimming", () => {
    expect(() => normalizeGuestName("  ")).toThrowError(expect.objectContaining({ code: "validation_failed" }));
    expect(() => normalizeGuestName(" x ")).toThrowError(expect.objectContaining({ code: "validation_failed" }));
    expect(normalizeGuestName("  Alex  ")).toBe("Alex");
  });

  it("rejects objectionable guest names after normalization", () => {
    expect(() => normalizeGuestName("s.h.i.t club")).toThrowError(
      expect.objectContaining({ code: "validation_failed" }),
    );
  });

  it("keeps out and waitlisted players off the public coming roster", () => {
    // `RSVP` rather than a written-out list, so an answer added to the vocabulary arrives
    // here without anyone remembering to widen an array — the case a literal cannot cover.
    expect(RSVP.filter((rsvp) => isPublicRosterPlayer({ rsvp }))).toEqual(["in", "conditional"]);
  });

  it("caps pending guests even when attackers rotate handles", () => {
    expect(() => assertPendingGuestCapacity(39, 40)).not.toThrow();
    expect(() => assertPendingGuestCapacity(40, 40)).toThrowError(
      expect.objectContaining({ code: "rate_limited" }),
    );
  });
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

  it("enforces server-provided guest-management authority", () => {
    expect(() => decideGuestApproval({
      canManageGuests: false,
      status: "filling",
      guest: pending,
      isFull: false,
    })).toThrowError(expect.objectContaining({ code: "forbidden" }));
  });

  it("returns without writing when the guest is already verified", () => {
    expect(decideGuestApproval({
      canManageGuests: true,
      status: "filling",
      guest: { isVerified: true },
      isFull: true,
    })).toBe("already_approved");
  });

  it("approves a new guest for the bench when the pitch is full", () => {
    expect(decideGuestApproval({
      canManageGuests: true,
      status: "filling",
      guest: pending,
      isFull: true,
    })).toBe("approve");
  });

  it.each([
    ["cancelled", "match_cancelled"],
    ["completed", "rsvp_closed"],
    ["settled", "rsvp_closed"],
  ] as const)("rejects approval for a %s match", (status, code) => {
    expect(() => decideGuestApproval({
      canManageGuests: true,
      status,
      guest: pending,
      isFull: false,
    })).toThrowError(expect.objectContaining({ code }));
  });
});

describe("guest rejection decisions", () => {
  const pending = { isVerified: false };

  it("requires guest-management authority to reject a pending guest", () => {
    expect(decideGuestRejection({ canManageGuests: true, status: "filling", guest: pending })).toBe("reject");
    expect(() => decideGuestRejection({ canManageGuests: false, status: "filling", guest: pending }))
      .toThrowError(expect.objectContaining({ code: "forbidden" }));
  });

  it("cannot be used as a second removal path for an approved guest", () => {
    expect(() => decideGuestRejection({
      canManageGuests: true,
      status: "filling",
      guest: { isVerified: true },
    })).toThrowError(expect.objectContaining({ code: "forbidden" }));
  });

  it.each([
    ["cancelled", "match_cancelled"],
    ["completed", "rsvp_closed"],
    ["settled", "rsvp_closed"],
  ] as const)("rejects rejection for a %s match", (status, code) => {
    expect(() => decideGuestRejection({ canManageGuests: true, status, guest: pending }))
      .toThrowError(expect.objectContaining({ code }));
  });
});

describe("shadow claim planning", () => {
  const now = new Date("2026-08-13T12:00:00.000Z");

  it("folds a shadow into an existing member and schedules the shadow for deletion", () => {
    const plan = planShadowClaim(
      { id: "shadow", rsvp: "in", isVerified: true, checkedInAt: now, attendance: "late" },
      { id: "member", rsvp: "out", isVerified: false, checkedInAt: null, attendance: "unknown" },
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
      { id: "shadow", rsvp: "in", isVerified: false, checkedInAt: null, attendance: "unknown" },
      undefined,
      "user-id",
      now,
    )).toEqual({
      kind: "attach",
      shadowId: "shadow",
      patch: { userId: "user-id", updatedAt: now },
    });
  });

  it("rejects the silent zero-row profile update that used to lose claim metadata", () => {
    expect(() => assertProfileUpdateCount(0)).toThrow("exactly one profile");
    expect(() => assertProfileUpdateCount(1)).not.toThrow();
  });
});
