import { BUNDLE_ID } from "@campus-ball/shared/config";

/**
 * The domain half of Android app links — CV-44, and the counterpart to CV-43's
 * `apple-app-site-association`.
 *
 * The intent filter shipped in `ca3b515` with `autoVerify: true`, which makes Android
 * verify this file before it will open the app without asking. **Until this route existed
 * the filter was inert rather than wrong** — an unverified filter simply does not claim the
 * link — so this is additive, and it is the whole of what Android needs from the web side.
 *
 * ## Why the fingerprint is configuration and not an import
 *
 * CV-43's Team ID could be imported because it was already a committed constant. **This one
 * genuinely is not in the repository**: it belongs to the keystore EAS holds, so it has to
 * be supplied. Declared in `.env.example` in the same commit as this route, which is the
 * distinction that matters — CV-43's first version read an invented variable that existed
 * nowhere, so a normal deploy would have answered 503 forever, and it shipped a test
 * asserting that 503 as the expected path. A configured deploy here answers 200.
 *
 * ## Why 503 rather than a document with a hole in it
 *
 * **Google caches what it fetches and re-verification is not on our schedule.** Serving a
 * malformed statement once can leave app links broken after the value is corrected, and the
 * symptom is indistinguishable from not having deployed. Refusing loudly costs a deploy;
 * answering with an empty fingerprint list costs a debugging session against somebody
 * else's cache.
 *
 * ## The path is `/.well-known/assetlinks.json`, extension included
 *
 * Unlike Apple's file this one *does* end in `.json`, so Next would serve it correctly from
 * `public/`. It is a route anyway, for one reason: the fingerprint comes from the
 * environment, and a static file cannot read one. The `content-type` being explicit is a
 * bonus rather than the argument.
 */
export const dynamic = "force-dynamic";

/**
 * Google accepts the fingerprint as colon-separated uppercase hex. Normalised rather than
 * trusted so a value pasted with lowercase hex or stray whitespace — which is how it arrives
 * from most terminals — does not silently fail verification, a failure whose only symptom is
 * links opening the browser.
 */
export function normalizeFingerprint(value: string): string {
  return value.trim().toUpperCase().replace(/\s+/g, "");
}

/**
 * A SHA-256 fingerprint is **32 bytes**, colon-separated — nothing shorter is a truncated
 * version of one, it is simply not one.
 *
 * **Normalising without validating was a blocker Codex New raised**, and my own test had
 * encoded the gap: it asserted `"ab:cd:ef"` normalises to `"AB:CD:EF"` as though a
 * three-byte value were an acceptable input. It is a paste that stopped early, and publishing
 * it produces a document that is syntactically valid, verifies nothing, reports no error, and
 * may be cached by Google in that state — the exact failure the 503 branch exists to prevent,
 * reached through the front door instead.
 */
export function isCompleteFingerprint(value: string): boolean {
  return /^[0-9A-F]{2}(:[0-9A-F]{2}){31}$/.test(value);
}

export function GET() {
  const configured = process.env.ANDROID_CERT_FINGERPRINT;
  const fingerprint = configured ? normalizeFingerprint(configured) : "";

  /**
   * **Missing and malformed refuse identically, and one error code covers both.** A value
   * that is present but not a complete fingerprint is not a different situation from an
   * absent one — in each case this server has no usable configuration, and publishing
   * anything would put an unverifiable document into Google's cache. The message names which
   * it was, so a log can tell them apart without the payload shape changing.
   */
  if (!isCompleteFingerprint(fingerprint)) {
    return new Response(
      JSON.stringify({
        error: "not_configured",
        message: configured
          ? "ANDROID_CERT_FINGERPRINT is not a complete SHA-256 fingerprint (32 colon-separated hex bytes). See .env.example."
          : "ANDROID_CERT_FINGERPRINT is not set. See .env.example.",
      }),
      { status: 503, headers: { "content-type": "application/json" } },
    );
  }

  return new Response(
    JSON.stringify([
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: BUNDLE_ID,
          sha256_cert_fingerprints: [fingerprint],
        },
      },
    ]),
    {
      status: 200,
      headers: {
        "content-type": "application/json",
        "cache-control": "public, max-age=300",
      },
    },
  );
}
