import type { ConfigContext, ExpoConfig } from "expo/config";
// Deliberately the `/config` subpath, not the package root. Expo evaluates this file
// with Node's ESM loader, which requires file extensions on relative imports — the
// barrel's extensionless re-exports fail there. config.ts has no imports of its own,
// so it loads cleanly. See WORKPLAN.md §7.0.
import { APP_NAME, APP_SCHEME, BUNDLE_ID, SITE_URL } from "@campus-ball/shared/config";
// A package subpath for the same reason `/config` is one. It deliberately exposes only the
// import-free config constant; the runtime linking helpers use bundler-style imports that
// Node cannot evaluate while Expo is loading this file.
import { SHARE_PATH_PREFIX } from "@campus-ball/shared/linking-config";

/**
 * Static defaults live in app.json; this layer supplies the identity values so the
 * app name is a one-line change in packages/shared/src/config.ts rather than a
 * find-and-replace across both front ends and the store listing.
 */
/**
 * EAS identity. Written here rather than in `app.json` because `eas init` can only
 * auto-write a static config — with a dynamic one it prints the id and expects you to
 * place it, which is where it usually ends up in the wrong file or not at all.
 *
 * `owner` is the Expo account the project belongs to; `projectId` is what associates this
 * source tree with builds, credentials and registered devices on that account. A wrong or
 * missing `projectId` produces a new empty project rather than an error.
 */
// The Expo *account* that owns the project, which is not the username you log in with —
// `eas init` rejected `nhyiramante1` and named `nhyiramante1s-team`, Expo's default team
// for a personal account. Getting this wrong fails loudly at init, which is the good case.
const EXPO_OWNER = "nhyiramante1s-team";
const EAS_PROJECT_ID = "6060896f-7791-46df-aa93-c51ef1d05818";

/**
 * **The web build served at ball.nhyiramante.com/app (owner, 2026-10-05, web app phase 1).** Set only by
 * the web export (`EXPO_WEB_BASE_URL=/app`): routes and assets live under that path and the build is one
 * page the site rewrites every `/app/*` request to. Native builds and the live-update runtime fingerprint
 * are resolved without it, so they never see these keys.
 */
const WEB_BASE_URL = process.env.EXPO_WEB_BASE_URL;

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  ...(WEB_BASE_URL
    ? {
        experiments: { ...config.experiments, baseUrl: WEB_BASE_URL },
        web: { ...config.web, output: "single" as const },
      }
    : {}),
  name: APP_NAME,
  slug: "real-ballers",
  scheme: APP_SCHEME,
  owner: EXPO_OWNER,
  extra: { ...config.extra, eas: { projectId: EAS_PROJECT_ID } },
  /**
   * EAS Update compatibility is derived from the native project fingerprint. Unlike the
   * appVersion policy, this changes when a native dependency or native configuration changes,
   * even while TestFlight builds continue to share the same public 1.0.0 version.
   */
  runtimeVersion: { policy: "fingerprint" },
  updates: {
    ...config.updates,
    url: `https://u.expo.dev/${EAS_PROJECT_ID}`,
    // The React runtime checks after the first render, so an unreachable update service never
    // delays startup. fallbackToCacheTimeout remains zero as a second launch-time safeguard.
    checkAutomatically: "NEVER",
    fallbackToCacheTimeout: 0,
  },
  plugins: [
    ...(config.plugins ?? []),
    [
      "expo-location",
      {
        locationWhenInUsePermission: `${APP_NAME} uses your precise location only when you check in, to verify that you are at the match venue.`,
      },
    ],
  ],
  ios: {
    ...config.ios,
    infoPlist: {
      ...config.ios?.infoPlist,
      NSLocationWhenInUseUsageDescription: `${APP_NAME} uses your precise location only when you check in, to verify that you are at the match venue.`,
    },
    bundleIdentifier: BUNDLE_ID,
    supportsTablet: false,
    // Adds the `com.apple.developer.applesignin` entitlement, without which
    // `expo-apple-authentication` cannot render Apple's button and the Apple flow is
    // rejected on device. The App ID already has the capability enabled; this is the
    // build's half of the same switch.
    //
    // **This is a native change: the installed development build predates it and will not
    // pick it up.** A new EAS build is required before Apple sign-in can be tested on the
    // phone — flagged rather than discovered.
    usesAppleSignIn: true,
    /**
     * CV-43. Makes a shared match link open the app instead of the website.
     *
     * **The share button is the product's growth loop and it currently leads out of the
     * app.** `ShareMatchButton` sends `${SITE_URL}/m/{slug}`, so a tester who installs the
     * app, shares a ball to the group chat and taps their own link lands on the web poster —
     * the cold-open surface built for strangers — rather than on the match screen they just
     * came from. `m/[slug].tsx` already exists to receive it; nothing routed to it.
     *
     * **Derived from `SITE_URL` rather than written out.** `packages/shared/src/config.ts` is
     * a frozen file and the host is already declared there; a second literal here is how the
     * two drift, and a mismatched `applinks:` entry fails *silently* — iOS simply opens
     * Safari, with no error anywhere.
     *
     * The domain half of this is `/.well-known/apple-app-site-association`, served by
     * `apps/web`. **Both halves must agree or neither works**, and Apple's CDN caches the
     * file, so a wrong deploy is not instantly correctable.
     *
     * **⚠️ THERE IS A THIRD PARTY TO THIS AND IT IS NOT IN THIS REPOSITORY.** An entitlement
     * only reaches the binary if the **App ID carries the capability** in the Apple Developer
     * Portal *and* the **provisioning profile used by the build was generated after that**.
     * The full chain, because every link has failed for somebody:
     *
     * 1. this file declares the entitlement;
     * 2. `eas build` normally **synchronises** supported capabilities to the App ID for you —
     *    unless `EXPO_NO_CAPABILITY_SYNC=1` is set, or the build identity lacks the account
     *    permission to write them;
     * 3. changing a capability **invalidates every provisioning profile containing that App
     *    ID**, so each **must be regenerated** — do not assume the next build does it silently;
     * 4. only then does the profile carry the entitlement.
     *
     * **This failed on 2026-08-17** with *"Provisioning profile doesn't include the Associated
     * Domains capability"*, after a queue rather than at compile time. **What that error
     * proves is that the selected profile lacked the entitlement — nothing more.** An earlier
     * version of this note read it as proof the portal capability was absent; Codex New's
     * review corrected that, and the distinction matters because the fix differs: a missing
     * capability needs the portal, a stale profile needs regeneration, and treating one as
     * the other buys another failed queue.
     *
     * **The preflight worth doing before paying for a build:** confirm the App ID shows the
     * capability, and that the profile for the target EAS profile was regenerated after it.
     * No test in this repository can check either — both are state in an Apple account.
     */
    associatedDomains: [`applinks:${new URL(SITE_URL).host}`],
  },
  android: {
    ...config.android,
    package: BUNDLE_ID,
    permissions: [
      ...new Set([
        ...(config.android?.permissions ?? []),
        "android.permission.ACCESS_COARSE_LOCATION",
        "android.permission.ACCESS_FINE_LOCATION",
      ]),
    ],
    /**
     * The Android half, written now because the cost is one block and the alternative is
     * discovering on the day somebody joins the beta on a Pixel that shared links do not
     * work there either. `autoVerify` is what makes the system open the app without asking;
     * it requires `/.well-known/assetlinks.json`, which is **not yet served** — see CV-44.
     * Until it is, this is inert rather than wrong: an unverified filter simply does not
     * claim the link.
     *
     * **The trailing slash on `pathPrefix` is load-bearing.** Android matches `pathPrefix` as
     * a literal prefix of the path, not as a path *segment* — so `"/m"` also claims
     * `/matches/{id}`, which exists on web as the authenticated dashboard route and has no
     * mobile screen behind it. The app would have swallowed those links and shown nothing.
     * Caught in review by Codex New; `pathPrefixMatches` in `@campus-ball/shared/linking` is the rule under
     * test, because asserting the literal here would only restate it.
     */
    intentFilters: [
      {
        action: "VIEW",
        autoVerify: true,
        data: [{ scheme: "https", host: new URL(SITE_URL).host, pathPrefix: SHARE_PATH_PREFIX }],
        category: ["BROWSABLE", "DEFAULT"],
      },
    ],
  },
});
