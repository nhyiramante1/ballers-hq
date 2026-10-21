import { boolean, pgTable, uuid } from 'drizzle-orm/pg-core';

/**
 * Additive rollout projection of the existing profiles table, not a new table.
 * Keep this separate until the owner applies 0043: adding it to the legacy table
 * object would make every implicit SELECT and INSERT reference a missing column.
 */
export const dayRatingProfiles = pgTable('profiles', {
  userId: uuid('user_id').primaryKey(),
  showDayRating: boolean('show_day_rating').notNull().default(true),
});
