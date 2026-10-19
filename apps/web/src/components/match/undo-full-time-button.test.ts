import { afterEach, describe, expect, it, vi } from "vitest";
import { submitFullTimeUndo } from "./undo-full-time-button";
describe("Full time undo transport", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("posts only to the authenticated undo route", async () => {
    const fetcher = vi.fn(async () => new Response(null, { status: 200 })); vi.stubGlobal("fetch", fetcher);
    await submitFullTimeUndo("match id");
    expect(fetcher).toHaveBeenCalledWith("/api/matches/match%20id/full-time/undo", { method: "POST" });
  });
  it("surfaces an expired window", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ message: "Undo window closed" }, { status: 409 })));
    await expect(submitFullTimeUndo("id")).rejects.toThrow("Undo window closed");
  });
});
