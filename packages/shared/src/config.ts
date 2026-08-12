/**
 * App identity. Kept in one place so the name is a single edit rather than a
 * find-and-replace across two front ends, the share card, push notifications and
 * the store listing.
 *
 * The name is provisional — expect it to change before launch. Anything that would
 * be painful to change later (bundle identifier, URL scheme) is deliberately listed
 * separately below, because those are NOT free to rename once the app has shipped.
 */

/** Display name. Safe to change at any time. */
export const APP_NAME = "Calvin Ballers";

/** Short form for tight spaces — nav bars, push titles, the share card header. */
export const APP_SHORT_NAME = "Calvin";

/** One-liner used on the landing page and the store listing. */
export const APP_TAGLINE = "Know who's actually coming.";

/**
 * Identity that is expensive to change after shipping.
 *
 * - BUNDLE_ID is permanent once the app is in App Store Connect; a change means a
 *   new app listing and losing every existing install.
 * - APP_SCHEME appears in universal links already shared into group chats.
 *
 * Both are intentionally not derived from APP_NAME, so renaming the app later
 * doesn't silently orphan installs and links.
 */
export const BUNDLE_ID = "com.nhyiramante.calvinballers";
export const APP_SCHEME = "calvinballers";

/** Public origin. Public match pages live at `${SITE_URL}/m/[slug]`. */
export const SITE_URL = "https://nhyiramante.com";

/**
 * Where the squad actually plays. Every kickoff time is formatted in this zone.
 *
 * ⚠️ CONFIRM THIS. An earlier version of the codebase had "Africa/Accra" hardcoded in
 * five separate files because the location was inferred rather than asked. It is a
 * single constant now precisely so that being wrong costs one line instead of a sweep
 * through both front ends, the share card and the fixtures.
 *
 * Set for Calvin University, Grand Rapids, Michigan. If the squad is somewhere else,
 * change these two values and nothing else.
 */
export const TIMEZONE = "America/Detroit";
export const LOCALE = "en-US";
