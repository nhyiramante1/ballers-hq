import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

const dir = (path: string) => fileURLToPath(new URL(path, import.meta.url));

function benchmarkWorkers(): number {
  const raw = process.env.DATABASE_BENCHMARK_WORKERS;
  const workers = Number(raw);
  if (!Number.isInteger(workers) || workers < 1) {
    throw new Error("DATABASE_BENCHMARK_WORKERS must be a positive integer");
  }
  return workers;
}

const workers = benchmarkWorkers();

// Benchmark-only configuration. The release configuration remains unchanged at one DB worker.
export default defineConfig({
  resolve: {
    alias: { "@": dir("./apps/web/src") },
  },
  test: {
    name: "database-benchmark",
    include: [
      "apps/web/src/**/*.database.test.{ts,tsx}",
      "packages/db/src/**/*.database.test.{ts,tsx}",
      "packages/db/src/testing.test.ts",
    ],
    exclude: ["**/node_modules/**", "**/dist/**", "**/.next/**", "**/.expo/**"],
    maxWorkers: workers,
    hookTimeout: 30_000,
    testTimeout: 20_000,
  },
});
