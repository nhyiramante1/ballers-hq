import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const dir = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/**
 * Split into projects so that `@/` can mean two different things.
 *
 * The previous config matched only `*.test.ts`, so every `*.test.tsx` in the repo was
 * silently excluded — three files, including the RSVP-selection test that brief F-2
 * explicitly required. They were not merely unrun: forced to run, they failed to load,
 * because a single flat config cannot resolve `@/` to both `apps/web/src` and
 * `apps/mobile/src`. A required test that never runs is worse than no test, because it
 * reports as coverage.
 *
 * No new dependencies are needed. None of the three tests want a DOM: the two web tests
 * use `react-dom/server`, and the mobile one inspects React elements directly. The
 * mobile project aliases `react-native` to `react-native-web`, which is already a
 * dependency there, since the bare package resolves only under Metro.
 */
const exclude = ["**/node_modules/**", "**/dist/**", "**/.next/**", "**/.expo/**"];
const databaseTests = [
  "apps/web/src/**/*.database.test.{ts,tsx}",
  "packages/db/src/**/*.database.test.{ts,tsx}",
  // Historical harness filename. New database tests use the explicit suffix above.
  "packages/db/src/testing.test.ts",
];
const concurrencyTests = ["apps/web/src/**/*.concurrency.test.{ts,tsx}"];

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "packages-fast",
          include: ["packages/**/src/**/*.test.{ts,tsx}"],
          exclude: [...exclude, "packages/db/src/**/*.database.test.{ts,tsx}", "packages/db/src/testing.test.ts"],
          sequence: { groupOrder: 0 },
        },
      },
      {
        resolve: {
          alias: { "@": dir("./apps/web/src") },
        },
        test: {
          name: "web-fast",
          include: ["apps/web/src/**/*.test.{ts,tsx}"],
          exclude: [...exclude, "**/*.database.test.{ts,tsx}", "**/*.concurrency.test.{ts,tsx}"],
          sequence: { groupOrder: 0 },
        },
      },
      {
        resolve: {
          /**
           * Array form rather than object, so an image extension can be matched by pattern.
           * Metro resolves an image `require` to a numeric asset id; Node cannot resolve one at
           * all, and the failure lands at collection — the whole suite, not one assertion.
           */
          alias: [
            // Matches the WHOLE specifier: a regex alias replaces only the matched portion, so a
            // pattern of just the extension would rewrite "…/x.webp" into "…/x<stub>".
            { find: /^.*\.(webp|png|jpg|jpeg|gif|svg)$/, replacement: dir("./apps/mobile/src/test-support/asset-stub.ts") },
            // Before the general `@/` rule, mirroring tsconfig's own `@/assets/*` -> `./assets/*`:
            // assets live outside `src`, so the broad alias would send them to a path that
            // does not exist.
            { find: /^@\/assets\//, replacement: dir("./apps/mobile/assets/") },
            { find: /^@\//, replacement: dir("./apps/mobile/src/") },
            { find: /^react-native$/, replacement: dir("./node_modules/react-native-web") },
            {
              find: /^react-native-safe-area-context$/,
              replacement: dir("./apps/mobile/src/test-support/safe-area-context-stub.tsx"),
            },
          ],
        },
        test: {
          name: "mobile-fast",
          include: ["apps/mobile/src/**/*.test.{ts,tsx}"],
          exclude,
          // Transformed rather than loaded by Node, so the `react-native` alias above and a test's
          // `vi.mock`s reach its imports. `auth-session-storage.test.ts` runs Better Auth's real
          // chunking storage adapter (#7 review, P1); loaded raw, it pulls React Native's Flow source.
          server: { deps: { inline: [/@better-auth\/expo/] } },
          sequence: { groupOrder: 0 },
        },
      },
      {
        resolve: {
          alias: { "@": dir("./apps/web/src") },
        },
        test: {
          name: "database",
          include: databaseTests,
          exclude,
          maxWorkers: 4,
          hookTimeout: 30_000,
          testTimeout: 20_000,
          sequence: { groupOrder: 1 },
        },
      },
      {
        resolve: {
          alias: { "@": dir("./apps/web/src") },
        },
        test: {
          name: "concurrency",
          include: concurrencyTests,
          exclude,
          fileParallelism: false,
          maxWorkers: 1,
          hookTimeout: 60_000,
          testTimeout: 20_000,
          sequence: { groupOrder: 2 },
        },
      },
    ],
  },
});
