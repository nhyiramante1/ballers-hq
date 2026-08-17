import { BUNDLE_ID } from "@campus-ball/shared/config";
import { afterEach, describe, expect, it, vi } from "vitest";

import { GET, isCompleteFingerprint, normalizeFingerprint } from "./route";

/**
 * CV-44. Tested for the reason CV-43 was: **every failure mode here is silent.** A wrong
 * or missing statement file does not error anywhere in this system — Android simply opens
 * the browser, which is indistinguishable from not having deployed, from a build signed
 * with a different key, and from Google not having re-verified yet.
 *
 * **The configured case is the expected one and is asserted first.** CV-43's first version
 * inverted that — it asserted a 503 against an invented variable, which encoded a
 * permanently broken deploy as tested. Here the variable is real and declared in
 * `.env.example` in this same commit; the 503 is a genuine branch, not the normal one.
 */
const FINGERPRINT = "AB:CD:EF:01:23:45:67:89:AB:CD:EF:01:23:45:67:89:AB:CD:EF:01:23:45:67:89:AB:CD:EF:01:23:45:67:89";

afterEach(() => vi.unstubAllEnvs());

describe("assetlinks.json", () => {
  it("serves the statement Google expects when configured", async () => {
    vi.stubEnv("ANDROID_CERT_FINGERPRINT", FINGERPRINT);

    const response = GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    // A top-level array, not an object. Google rejects the object form, and the difference
    // is invisible until links quietly stop opening the app.
    expect(Array.isArray(body)).toBe(true);
    expect(body[0]).toMatchObject({
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        // Imported rather than retyped: the intent filter uses `BUNDLE_ID` as the package,
        // and a second copy here is how the two drift into a statement that verifies nothing.
        package_name: BUNDLE_ID,
        sha256_cert_fingerprints: [FINGERPRINT],
      },
    });
  });

  /**
   * Refusing beats a document with a hole in it: Google caches what it fetches, so one
   * malformed statement can outlive the correction, and the symptom looks exactly like not
   * having deployed.
   */
  it("refuses loudly rather than publishing an empty fingerprint list", async () => {
    vi.stubEnv("ANDROID_CERT_FINGERPRINT", "");

    const response = GET();

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: "not_configured" });
  });

  /**
   * **The blocker Codex New found, and my own test had encoded the gap** — it asserted that
   * `"ab:cd:ef"` normalises to `"AB:CD:EF"` as though a three-byte value were acceptable
   * input. It is a paste that stopped early, and serving it publishes a document that is
   * syntactically valid, verifies nothing, reports no error, and may sit in Google's cache
   * in that state.
   */
  it.each([
    ["truncated", "AB:CD:EF"],
    ["non-hex", FINGERPRINT.replace("AB", "ZZ")],
    ["one byte short", FINGERPRINT.split(":").slice(0, 31).join(":")],
    ["unseparated", FINGERPRINT.replace(/:/g, "")],
  ])("refuses a %s fingerprint with the same 503 as a missing one", async (_label, value) => {
    vi.stubEnv("ANDROID_CERT_FINGERPRINT", value);

    const response = GET();

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: "not_configured" });
  });

  describe("normalizeFingerprint", () => {
    /**
     * Normalisation only. Whether the result is a *usable* fingerprint is
     * `isCompleteFingerprint`'s question, and the route asks both — which is the separation
     * the first version of this file did not have.
     */
    it("accepts the spellings a paste produces", () => {
      expect(normalizeFingerprint(`  ${FINGERPRINT.toLowerCase()}  `)).toBe(FINGERPRINT);
      expect(normalizeFingerprint(`${FINGERPRINT}\n`)).toBe(FINGERPRINT);
      expect(normalizeFingerprint(FINGERPRINT.replace(":", ": "))).toBe(FINGERPRINT);
    });

    it("leaves an already-correct value untouched", () => {
      expect(normalizeFingerprint(FINGERPRINT)).toBe(FINGERPRINT);
    });
  });

  describe("isCompleteFingerprint", () => {
    it("accepts exactly 32 colon-separated hex bytes", () => {
      expect(isCompleteFingerprint(FINGERPRINT)).toBe(true);
      expect(FINGERPRINT.split(":")).toHaveLength(32);
    });

    it("rejects a value that is one byte too short or too long", () => {
      expect(isCompleteFingerprint(FINGERPRINT.split(":").slice(0, 31).join(":"))).toBe(false);
      expect(isCompleteFingerprint(`${FINGERPRINT}:AB`)).toBe(false);
    });

    it("rejects lowercase, since the route validates only after normalising", () => {
      // Not a judgement about the input: it is the contract between the two functions, and
      // checking them in the wrong order would refuse every ordinary paste.
      expect(isCompleteFingerprint(FINGERPRINT.toLowerCase())).toBe(false);
    });
  });
});
