import { describe, expect, it } from "vitest";
import { assertCreateTiming, assertPublishAllowed } from "./service";

const now = new Date("2026-08-15T18:00:00.000Z");
const future = new Date("2026-08-15T20:00:00.000Z");

describe("match creation timing", () => {
  it("accepts a future kickoff", () => {
    expect(() => assertCreateTiming(future, now)).not.toThrow();
  });

  it.each([now, new Date(now.getTime() - 1)])("rejects a kickoff at or before now", (kickoffAt) => {
    expect(() => assertCreateTiming(kickoffAt, now)).toThrowError(
      expect.objectContaining({ code: "validation_failed" }),
    );
  });
});

describe("match publication", () => {
  it("allows the host to publish a future draft", () => {
    expect(assertPublishAllowed({ isHost: true, status: "draft", kickoffAt: future, now })).toBe("publish");
  });

  it("is idempotent for an already-published match", () => {
    expect(assertPublishAllowed({ isHost: true, status: "filling", kickoffAt: future, now }))
      .toBe("already_published");
  });

  it("hides a draft from non-hosts", () => {
    expect(() => assertPublishAllowed({ isHost: false, status: "draft", kickoffAt: future, now }))
      .toThrowError(expect.objectContaining({ code: "not_found" }));
  });

  it("rejects publication at kickoff", () => {
    expect(() => assertPublishAllowed({ isHost: true, status: "draft", kickoffAt: now, now }))
      .toThrowError(expect.objectContaining({ code: "rsvp_closed" }));
  });
});
