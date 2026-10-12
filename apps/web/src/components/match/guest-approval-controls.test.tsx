import { afterEach, describe, expect, it, vi } from "vitest";

import { submitGuestDecision } from "./guest-approval-controls";

describe("submitGuestDecision", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["approve", "POST", "/api/matches/match%20id/guests/player%2Fid/approve"],
    ["reject", "DELETE", "/api/matches/match%20id/guests/player%2Fid"],
  ] as const)("sends %s to the shared authenticated route", async (decision, method, path) => {
    const fetcher = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetcher);

    await submitGuestDecision("match id", "player/id", decision);

    expect(fetcher).toHaveBeenCalledWith(path, expect.objectContaining({ method }));
  });

  it("surfaces the server's refusal message", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(
      { message: "Guest approval is closed" },
      { status: 409 },
    )));

    await expect(submitGuestDecision("match", "player", "approve"))
      .rejects.toThrow("Guest approval is closed");
  });
});
