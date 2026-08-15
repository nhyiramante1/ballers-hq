import type { ConfigContext, ExpoConfig } from "expo/config";
// Deliberately the `/config` subpath, not the package root. Expo evaluates this file
// with Node's ESM loader, which requires file extensions on relative imports — the
// barrel's extensionless re-exports fail there. config.ts has no imports of its own,
// so it loads cleanly. See WORKPLAN.md §7.0.
import { APP_NAME, APP_SCHEME, BUNDLE_ID } from "@campus-ball/shared/config";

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

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: APP_NAME,
  slug: "real-ballers",
  scheme: APP_SCHEME,
  owner: EXPO_OWNER,
  extra: { ...config.extra, eas: { projectId: EAS_PROJECT_ID } },
  ios: {
    ...config.ios,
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
  },
  android: {
    ...config.android,
    package: BUNDLE_ID,
  },
});
