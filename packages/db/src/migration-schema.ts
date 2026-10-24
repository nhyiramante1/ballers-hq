/** Full desired schema for Drizzle Kit; runtime keeps pre-migration profile reads safe. */
export * from './schema';
import { boolean, check, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
export { referrals } from './referral-schema';
import { sql } from 'drizzle-orm';
import { profileColumns } from './schema';

export const profiles = pgTable('profiles', {
  ...profileColumns(),
  showDayRating: boolean('show_day_rating').notNull().default(true),
  referralCode: text('referral_code').unique('profiles_referral_code_unique'),
  referralAttempts: integer('referral_attempts').notNull().default(0),
  referralWindowAt: timestamp('referral_window_at', { withTimezone: true }),
}, t => [
  check('profiles_referral_code_valid', sql`${t.referralCode} is null or ${t.referralCode} ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$'`),
  check('profiles_lineup_view_mode_valid', sql`${t.lineupViewMode} in ('both', 'ours')`),
  check('profiles_lineup_view_revision_valid', sql`${t.lineupViewRevision} >= 0`),
  check('profiles_social_platform_valid', sql`${t.socialPlatform} is null or ${t.socialPlatform} in ('snapchat', 'instagram', 'x', 'other')`),
]);
