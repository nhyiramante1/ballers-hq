/**
 * Import-free linking constants consumed by Expo's native ESM config loader.
 *
 * Keep this separate from `linking/index.ts`: the runtime linking helpers import other
 * TypeScript modules through bundler-style paths, which Expo cannot evaluate while loading
 * `app.config.ts` before Metro starts.
 */
export const SHARE_PATH_PREFIX = "/m/";
