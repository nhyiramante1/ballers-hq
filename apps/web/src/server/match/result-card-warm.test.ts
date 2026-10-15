import type { Db } from "@campus-ball/db";
import { afterEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ after: vi.fn(), card: vi.fn().mockResolvedValue({ version: "rp1-current" }) }));
vi.mock("next/server", () => ({ after: mocks.after }));
vi.mock("./result-card", () => ({ loadResultCardData: mocks.card }));
import { warmResultCard, scheduleResultCardWarm } from "./result-card-warm";
import { SITE_URL } from "@campus-ball/shared/config";

const db = { select: () => ({ from: () => ({ where: async () => [{ slug: "finished-ball" }] }) }) } as unknown as Db;
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("best-effort result-card warming", () => {
  it("fetches and consumes both versioned feed variants, without credentials or caller host", async () => {
    const body = vi.fn().mockResolvedValue(new ArrayBuffer(0));
    const send = vi.fn().mockResolvedValue({ ok: true, arrayBuffer: body });
    await warmResultCard(db, "id", send);
    expect(send).toHaveBeenCalledTimes(2);
    for (const [url, options] of send.mock.calls) {
      expect(url.origin).toBe(new URL(SITE_URL).origin);
      expect(url.searchParams.get("v")).toBe("rp1-current");
      expect(url.searchParams.get("format")).toBe("feed");
      expect(options).toEqual({ signal: expect.any(AbortSignal) });
    }
    expect(body).toHaveBeenCalledTimes(2);
  });
  it("contains transport failures", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await expect(warmResultCard(db, "id", vi.fn().mockRejectedValue(new Error("offline")))).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledOnce();
  });
  it("registers after-response work rather than awaiting it or making a test-time live request", () => {
    mocks.after.mockClear();
    scheduleResultCardWarm(db, "id");
    expect(mocks.after).not.toHaveBeenCalled();
    vi.stubEnv("NODE_ENV", "production");
    scheduleResultCardWarm(db, "id");
    expect(mocks.after).toHaveBeenCalledWith(expect.any(Function));
    mocks.after.mockImplementationOnce(() => { throw new Error("no request context"); });
    expect(() => scheduleResultCardWarm(db, "id")).not.toThrow();
  });
});
