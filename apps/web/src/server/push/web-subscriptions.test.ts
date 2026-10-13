import { describe, expect, it, vi } from "vitest";
import { createECDH } from "node:crypto";

import { ApiError } from "../errors";
import {
  coarseBrowserFamily,
  validateWebPushEndpoint,
  webPushPublicConfig,
} from "./web-subscriptions";

const vapid = createECDH("prime256v1");
vapid.generateKeys();
const PUBLIC_KEY = vapid.getPublicKey().toString("base64url");

describe("web push public configuration", () => {
  it("returns only a public key and deterministic identifier", () => {
    const config = webPushPublicConfig({ WEB_PUSH_VAPID_PUBLIC_KEY: PUBLIC_KEY });
    expect(config).toEqual({ publicKey: PUBLIC_KEY, keyId: expect.any(String) });
    expect(config.keyId).toHaveLength(16);
    expect(config).not.toHaveProperty("privateKey");
  });

  it("treats absent or malformed configuration as a server fault", () => {
    expect(() => webPushPublicConfig({ WEB_PUSH_VAPID_PUBLIC_KEY: undefined }))
      .toThrow("WEB_PUSH_VAPID_PUBLIC_KEY is not configured");
    expect(() => webPushPublicConfig({ WEB_PUSH_VAPID_PUBLIC_KEY: "not-a-p256-key" }))
      .toThrow("WEB_PUSH_VAPID_PUBLIC_KEY is invalid");
  });
});

describe("web push endpoint validation", () => {
  it.each([
    "https://fcm.googleapis.com/fcm/send/opaque-token",
    "https://updates.push.services.mozilla.com/wpush/v2/opaque-token",
    "https://web.push.apple.com/QPUSH/opaque-token",
    "https://wns2-ny3p.notify.windows.com/w/?token=opaque",
  ])("accepts an approved browser push service: %s", (endpoint) => {
    expect(validateWebPushEndpoint(endpoint)).toBe(endpoint);
  });

  it.each([
    ["http://fcm.googleapis.com/fcm/send/token", "protocol"],
    ["https://user:password@fcm.googleapis.com/fcm/send/token", "credentials"],
    ["https://fcm.googleapis.com:8443/fcm/send/token", "port"],
    ["https://fcm.googleapis.com/fcm/send/token#fragment", "fragment"],
    ["https://127.0.0.1/push", "private_network"],
    ["https://10.0.0.1/push", "private_network"],
    ["https://[::1]/push", "private_network"],
    ["https://push.attacker.example/token", "host_allowlist"],
    ["https://fcm.googleapis.com.attacker.example/token", "host_allowlist"],
    ["not a url", "url"],
    [`https://fcm.googleapis.com/${"x".repeat(2049)}`, "length"],
  ])("refuses unsafe endpoint %s without logging its opaque path", (endpoint, reason) => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    expect(() => validateWebPushEndpoint(endpoint)).toThrow(ApiError);
    expect(warning).toHaveBeenCalledWith(
      "[web-push] subscription endpoint refused",
      expect.objectContaining({ reason }),
    );
    expect(JSON.stringify(warning.mock.calls)).not.toContain("fcm/send/token");
    expect(JSON.stringify(warning.mock.calls)).not.toContain("password");
    warning.mockRestore();
  });
});

describe("coarse browser labels", () => {
  it.each([
    ["Mozilla/5.0 Chrome/140.0.0.0 Safari/537.36", "chrome"],
    ["Mozilla/5.0 Chrome/140.0.0.0 Safari/537.36 Edg/140.0", "edge"],
    ["Mozilla/5.0 Firefox/143.0", "firefox"],
    ["Mozilla/5.0 Version/26.0 Mobile Safari/604.1", "safari"],
    ["Some Browser", "other"],
    [null, null],
  ] as const)("reduces a full user agent to %s -> %s", (userAgent, family) => {
    expect(coarseBrowserFamily(userAgent)).toBe(family);
  });
});
