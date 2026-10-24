import { check, index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './schema';

/** Separate projection keeps implicit legacy profile reads safe before 0044. */
export const referralProfiles = pgTable('profiles', {
  userId: uuid('user_id').primaryKey(),
  referralCode: text('referral_code').unique(),
  referralAttempts: integer('referral_attempts').notNull().default(0),
  referralWindowAt: timestamp('referral_window_at', { withTimezone: true }),
});
export const referrals = pgTable('referrals', {
  referredUserId: uuid('referred_user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  referrerUserId: uuid('referrer_user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  qualifiedAt: timestamp('qualified_at', { withTimezone: true }),
}, t => [
  check('referrals_not_self', sql`${t.referredUserId} <> ${t.referrerUserId}`),
  index('referrals_referrer_qualified_idx').on(t.referrerUserId).where(sql`${t.qualifiedAt} is not null`),
]);
