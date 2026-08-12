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
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: APP_NAME,
  slug: "calvin-ballers",
  scheme: APP_SCHEME,
  ios: {
    ...config.ios,
    bundleIdentifier: BUNDLE_ID,
    supportsTablet: false,
  },
  android: {
    ...config.android,
    package: BUNDLE_ID,
  },
});
