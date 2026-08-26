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
const databaseTests = ["apps/web/src/**/*.database.test.{ts,tsx}", "packages/db/src/testing.test.ts"];

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "packages-fast",
          include: ["packages/**/src/**/*.test.{ts,tsx}"],
          exclude: [...exclude, "packages/db/src/testing.test.ts"],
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
          exclude: [...exclude, "**/*.database.test.{ts,tsx}"],
          sequence: { groupOrder: 0 },
        },
      },
      {
        resolve: {
          alias: {
            "@": dir("./apps/mobile/src"),
            "react-native": dir("./node_modules/react-native-web"),
          },
        },
        test: {
          name: "mobile-fast",
          include: ["apps/mobile/src/**/*.test.{ts,tsx}"],
          exclude,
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
          maxWorkers: 1,
          sequence: { groupOrder: 1 },
        },
      },
    ],
  },
});
