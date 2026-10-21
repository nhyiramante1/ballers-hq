import { config as loadEnv } from "dotenv";
import { defineConfig } from "drizzle-kit";

/**
 * Read the web app's env rather than keeping a second copy of DATABASE_URL here.
 * One source of truth: a migration and the running app can never disagree about
 * which database they are pointed at.
 */
loadEnv({ path: "../../apps/web/.env.local" });

export default defineConfig({
  schema: "./src/migration-schema.ts",
  out: "./migrations",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env["DATABASE_URL"] ?? "",
  },
  casing: "snake_case",
});
