/**
 * What a shared link may open in this app — CV-43.
 *
 * Declared here rather than inline in `app.config.ts` so the rule can be tested. Expo's
 * config is evaluated by a separate loader and asserting a literal inside it would only
 * restate the literal; what needs checking is which URLs the filter actually claims.
 */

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
export const SHARE_PATH_PREFIX = "/m/";

/**
 * Android's rule, as a function, so a test can ask about real paths instead of about a
 * string. Deliberately literal `startsWith` rather than a regex or a segment split: the
 * point is to model what Android does, and a stricter model here would hide the very
 * behaviour that made `"/m"` wrong.
 */
export function pathPrefixMatches(prefix: string, path: string): boolean {
  return path.startsWith(prefix);
}
