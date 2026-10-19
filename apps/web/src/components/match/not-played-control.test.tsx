import { afterEach, describe, expect, it, vi } from "vitest";
import { submitNotPlayed } from "./not-played-control";

describe("not played browser write", () => {
  afterEach(() => vi.unstubAllGlobals());
  it.each([false, true])("sends the explicit mark/undo choice (%s) to the shared route", async undo => {
    const fetcher = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    await submitNotPlayed("match id", undo);
    expect(fetcher).toHaveBeenCalledWith("/api/matches/match%20id/not-played", expect.objectContaining({
      method: "POST", body: JSON.stringify({ undo }),
    }));
  });
  it("shows the server's expired-window refusal", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ message: "The 72-hour undo window has closed" }, { status: 409 })));
    await expect(submitNotPlayed("match", true)).rejects.toThrow("The 72-hour undo window has closed");
  });
});
