import { describe, expect, it, vi } from "vitest";

import { createSubmissionGuard, guestErrorCopy, GuestTapInError, guestSuccessCounts, submitGuestTapIn, validateGuestTapIn } from "./guest-tap-in";

describe("guest tap-in view model", () => {
  it("returns field errors from the frozen schema", () => {
    expect(validateGuestTapIn({ name: "A", snapHandle: "x" })).toEqual({
      name: expect.any(String),
      snapHandle: expect.any(String),
    });
  });

  it("keeps name as the only required field and validates optional shirt metadata", () => {
    expect(validateGuestTapIn({ name: "Ama Mensah" })).toEqual({});
    expect(validateGuestTapIn({ name: "Ama Mensah", jerseyNo: 100 })).toHaveProperty("jerseyNo");
    expect(validateGuestTapIn({ name: "Ama Mensah", preferredPosition: "gk" })).toEqual({});
  });

  it("posts the exact endpoint and payload", async () => {
    const submit = vi.fn(async () => new Response(JSON.stringify({
      slug: "friday-fill", status: "filling", venueName: "Phi Chi", venueArea: "Calvin University",
      kickoffAt: "2026-08-15T16:00:00.000Z",
    timezone: "America/Detroit", minPlayers: 10,
      counts: { confirmed: 6, guestsPending: 2, expectedTurnout: 5.2, checkedIn: 0 }, players: [], roles: [],
    }), { status: 200, headers: { "Content-Type": "application/json" } }));
    await submitGuestTapIn("friday-fill", { name: "Ama Mensah", snapHandle: "amam" }, submit);
    expect(submit).toHaveBeenCalledWith("/api/public/matches/friday-fill/tap-in", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Ama Mensah", snapHandle: "amam" }),
    });
  });

  it("guards against double submission", async () => {
    let resolve: (() => void) | undefined;
    const operation = vi.fn(() => new Promise<void>((done) => { resolve = done; }));
    const guarded = createSubmissionGuard();
    const first = guarded(operation);
    expect(await guarded(operation)).toBeNull();
    expect(operation).toHaveBeenCalledTimes(1);
    resolve?.();
    await first;
  });

  it("maps rate limit, missing match, and generic errors distinctly", () => {
    expect(guestErrorCopy(new GuestTapInError("rate_limited", ""))).toContain("Too many");
    expect(guestErrorCopy(new GuestTapInError("not_found", ""))).toContain("no longer available");
    expect(guestErrorCopy(new GuestTapInError("server_error", ""))).toContain("went wrong");
  });

  it("increments pending guests without increasing confirmed", () => {
    const base = {
      slug: "match", status: "filling" as const, venueName: "Phi Chi", venueArea: "Calvin University",
      kickoffAt: "2026-08-15T16:00:00.000Z",
    timezone: "America/Detroit", minPlayers: 10,
      counts: { confirmed: 6, guestsPending: 1, expectedTurnout: 5, checkedIn: 0 }, players: [], roles: [],
    };
    const updated = { ...base, counts: { ...base.counts, confirmed: 7, guestsPending: 2 } };
    expect(guestSuccessCounts(base, updated)).toEqual({ confirmed: 6, guestsPending: 2 });
  });
});
