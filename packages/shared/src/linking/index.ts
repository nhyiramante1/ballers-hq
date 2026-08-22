/**
 * What a shared link may open in this app — CV-43.
 *
 * Declared here rather than inline in `app.config.ts` so the rule can be tested. Expo's
 * config is evaluated by a separate loader and asserting a literal inside it would only
 * restate the literal; what needs checking is which URLs the filter actually claims.
 */

import { SITE_URL } from "../config";
export { SHARE_PATH_PREFIX } from "../linking-config";

/**
 * The canonical link for a match, shared into a chat and typed into "Open in app".
 *
 * **Moved here from `apps/mobile/src/lib/share-match.ts`, which is where the only caller
 * used to be — until the web public-match page needed the identical string.** That page's
 * "Open in Calvin Ballers" button was built against `${APP_SCHEME}://m/${slug}`, a custom
 * URL scheme rather than this universal link, and sandboxed in-app browsers (Snapchat's
 * among them) routinely block navigation to non-`http(s)` schemes as a deliberate anti-
 * churn measure — the OS-level Universal/App Link handoff a plain `https://` link gets
 * a chance at never fires for a scheme link at all. One declaration means the fix cannot
 * exist on one side and not the other the way the two-parser shape (CV-49) already has.
 *
 * **Interpolated rather than built through `new URL()`**: this package's `tsconfig.json`
 * carries only `lib: ["ES2022"]` — no DOM, no Node — since it ships to a browser, a
 * server and Hermes, and none of those type environments should be assumed. `SITE_URL`
 * has no trailing slash and a slug never has a leading one, so concatenation is exact,
 * not an approximation of what the constructor would have produced.
 */
export function publicMatchUrl(slug: string): string {
  return `${SITE_URL}/m/${slug}`;
}

/**
 * **The trailing slash is the whole point.**
 *
 * Android matches `pathPrefix` as a literal string prefix, not as a path segment, so `"/m"`
 * claims `/matches/{id}` as well as `/m/{slug}`. `/matches/{id}` is the web dashboard's
 * authenticated match route and has no mobile screen behind it — the app would have taken
 * those links off the browser and shown nothing.
 *
 * iOS is not exposed to this: its AASA `components` pattern is `"/m/*"`, which is already
 * segment-anchored. The two platforms specify path matching differently, which is exactly
 * how one of them ends up quietly wider than the other.
 */
/**
 * Android's rule, as a function, so a test can ask about real paths instead of about a
 * string. Deliberately literal `startsWith` rather than a regex or a segment split: the
 * point is to model what Android does, and a stricter model here would hide the very
 * behaviour that made `"/m"` wrong.
 */
export function pathPrefixMatches(prefix: string, path: string): boolean {
  return path.startsWith(prefix);
}
