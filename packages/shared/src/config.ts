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
 *
 * **Deliberately de-branded from "calvin" on 2026-08-14, at the owner's decision, while
 * both values are still free to change** — nothing exists in App Store Connect yet, so
 * this cost one line today and would have cost a new listing and every install later. The
 * display name stays `Calvin Ballers`; that one is mutable and is not what this block is
 * protecting. If the squad ever outgrows one campus, the permanent strings already do not
 * say otherwise.
 *
 * The claim above only holds if every consumer reads these constants. When this changed,
 * `public-match-view.tsx` was found hardcoding `calvinballers://` in the "open in app"
 * link — the one control on the page a stranger taps — so the single source of truth had
 * a silent second copy in the highest-traffic place it could have had one. Fixed in the
 * same commit. Grep both values before assuming a rename is a one-line change.
 */
export const BUNDLE_ID = "com.nhyiramante.realballers";
export const APP_SCHEME = "realballers";

/**
 * Public origin. Public match pages live at `${SITE_URL}/m/[slug]`.
 *
 * **A subdomain, not the apex, and that is load-bearing rather than tidy.** `nhyiramante.com`
 * serves the owner's portfolio, and this app has no `basePath` — it claims `/`, `/create`,
 * `/sign-in`, `/m/[slug]` and `/api/*`. Pointing it at the apex would replace the portfolio
 * with a football app. Set 2026-08-14 at the owner's decision.
 *
 * Whatever this is, `BETTER_AUTH_URL` must match it in production: every OAuth callback is
 * registered against that origin, and a disagreement fails at the provider rather than
 * anywhere a test would notice. The OG share card also prints this host onto the image, so
 * a wrong value here is visible in every group chat the link reaches.
 */
export const SITE_URL = "https://ball.nhyiramante.com";
export const PRIVACY_URL = `${SITE_URL}/privacy`;
export const SUPPORT_URL = `${SITE_URL}/support`;
export const COMMUNITY_STANDARDS_URL = `${SITE_URL}/community-standards`;
/**
 * **Owner unfroze this file for the addition, 2026-08-25.** Community standards says what conduct
 * is not allowed; this says who owns what — which matters here because the product runs on things
 * players write. Reachable from Account beside the other three, so the answer is in the app rather
 * than only on the site somebody would have to think to visit.
 */
export const COPYRIGHT_URL = `${SITE_URL}/copyright`;

/**
 * **The reachable human, which App Review requires and a portfolio link is not.**
 *
 * The support page previously pointed at `nhyiramante.com` and offered no way to actually reach
 * anybody. Apple wants a working contact method on the support URL, and a reviewer who cannot
 * find one has a reason to reject that costs a build slot to answer.
 *
 * Declared here rather than typed into the page so the store listing, the support page and any
 * later in-app link cannot drift to three different addresses.
 */
export const SUPPORT_EMAIL = "nhyiramante1@gmail.com";

/**
 * **The numeric App Store id, which does not exist yet — CV-181.**
 *
 * An App Store link needs this number; the bundle identifier cannot stand in for it. It is issued
 * when the app record is created in App Store Connect and **nothing in this repository knows it**,
 * so the update gate treats a missing id as "no store link available" and shows the person what to
 * do in words rather than a button that opens nothing.
 *
 * **Android needs no equivalent** — `market://details?id=${BUNDLE_ID}` is built from the package
 * name, which is already known.
 *
 * Fill this in once the record exists. It is one line here and nothing else moves.
 */
export const APP_STORE_ID: string | null = null;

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

/**
 * The account-setup flow the current clients understand.
 *
 * Stored per account so completion survives reinstall and device changes. Increment only when
 * a later release introduces a materially new setup flow that existing accounts should see.
 */
export const CURRENT_ONBOARDING_VERSION = 1;
