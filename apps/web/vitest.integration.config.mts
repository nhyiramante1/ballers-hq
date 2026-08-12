import { defineConfig } from "vitest/config";

/**
 * Integration tests only. Kept out of the root config on purpose: these hit a real
 * database, so `pnpm test` must never need one. Run explicitly with
 *   pnpm --filter @campus-ball/web test:integration
 */
export default defineConfig({
  test: {
    include: ["scripts/**/*.test.ts"],
    testTimeout: 60_000,
    hookTimeout: 60_000,
    // Shared database rows; parallel files would trip over each other.
    fileParallelism: false,
  },
});
