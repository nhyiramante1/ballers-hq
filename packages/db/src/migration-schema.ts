/** Full desired schema for Drizzle Kit; runtime keeps pre-migration profile reads safe. */
export * from './schema';
import { boolean, check, pgTable } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { profileColumns } from './schema';

export const profiles = pgTable('profiles', {
  ...profileColumns(),
  showDayRating: boolean('show_day_rating').notNull().default(true),
}, t => [
  check('profiles_lineup_view_mode_valid', sql`${t.lineupViewMode} in ('both', 'ours')`),
  check('profiles_lineup_view_revision_valid', sql`${t.lineupViewRevision} >= 0`),
  check('profiles_social_platform_valid', sql`${t.socialPlatform} is null or ${t.socialPlatform} in ('snapchat', 'instagram', 'x', 'other')`),
]);
