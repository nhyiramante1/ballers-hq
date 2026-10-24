import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export * as schema from "./schema";
export * from "./schema";
export { dayRatingProfiles } from './day-rating-schema';
export { referralProfiles, referrals } from './referral-schema';

let client: ReturnType<typeof postgres> | undefined;

export function getDb() {
  const url = process.env["DATABASE_URL"];
  if (!url) throw new Error("DATABASE_URL is not set");
  // Reused across hot reloads and serverless invocations; opening a pool per call
  // exhausts Neon's connection limit fast.
  client ??= postgres(url, { prepare: false });
  return drizzle(client, { schema });
}

export type Db = ReturnType<typeof getDb>;
