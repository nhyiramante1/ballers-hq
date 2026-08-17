import { BUNDLE_ID } from "@campus-ball/shared/config";
import { afterEach, describe, expect, it, vi } from "vitest";

import { GET, normalizeFingerprint } from "./route";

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

  describe("normalizeFingerprint", () => {
    /**
     * The value arrives pasted from a terminal, and every one of these spellings is the same
     * key. A mismatch does not error — it fails verification silently, which is the whole
     * hazard of this file.
     */
    it("accepts the spellings a paste produces", () => {
      expect(normalizeFingerprint("  ab:cd:ef  ")).toBe("AB:CD:EF");
      expect(normalizeFingerprint("AB:CD:EF\n")).toBe("AB:CD:EF");
      expect(normalizeFingerprint("AB:CD: EF")).toBe("AB:CD:EF");
    });

    it("leaves an already-correct value untouched", () => {
      expect(normalizeFingerprint(FINGERPRINT)).toBe(FINGERPRINT);
    });
  });
});
