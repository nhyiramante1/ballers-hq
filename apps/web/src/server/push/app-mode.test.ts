import { describe, expect, it } from "vitest";
import { deviceReceivesMode, type ModeDevice } from "./transactional";

const device = (overrides: Partial<ModeDevice> = {}): ModeDevice => ({
  userId: "10000000-0000-4000-8000-000000000001",
  token: "device",
  platform: "ios",
  clientBuild: "20",
  appMode: "playing",
  lastSeenAt: new Date("2026-09-23T12:00:00.000Z"),
  ...overrides,
});

describe("account-mode push routing", () => {
  it("treats every unmarked installation as playing even after another device switches the account", () => {
    const legacy = device({ clientBuild: null, appMode: "organizing" });
    expect(deviceReceivesMode(legacy, "playing", new Set())).toBe(true);
    expect(deviceReceivesMode(legacy, "organizing", new Set())).toBe(false);
  });

  it("uses the stored account mode for marked installations", () => {
    const organizing = device({ appMode: "organizing" });
    expect(deviceReceivesMode(organizing, "organizing", new Set())).toBe(true);
    expect(deviceReceivesMode(organizing, "playing", new Set())).toBe(false);
  });

  it("always delivers a confirmed player's own match in either stored mode", () => {
    const organizing = device({ appMode: "organizing" });
    expect(deviceReceivesMode(organizing, "playing", new Set([organizing.userId]))).toBe(true);
  });

  it("does not let player participation turn fixture-category traffic into global noise", () => {
    const playing = device({ appMode: "playing" });
    expect(deviceReceivesMode(playing, "organizing", new Set([playing.userId]))).toBe(false);
  });
});
