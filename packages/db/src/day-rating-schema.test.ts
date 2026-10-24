import { expect, it } from 'vitest';
import { getTableColumns } from 'drizzle-orm';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { profiles as runtimeProfiles } from './schema';
import { profiles as migrationProfiles } from './migration-schema';
import * as runtimeSchema from './schema';
import * as migrationSchema from './migration-schema';

it('keeps runtime profile queries safe before migration while Kit retains the full desired schema', () => {
  const runtime = getTableColumns(runtimeProfiles), desired = getTableColumns(migrationProfiles);
  expect(Object.keys(desired)).toEqual([...Object.keys(runtime), 'showDayRating', 'referralCode', 'referralAttempts', 'referralWindowAt']);
  expect(desired.showDayRating).toMatchObject({ name: 'show_day_rating', notNull: true, default: true });
  expect(getTableConfig(migrationProfiles).checks.map(c => c.name)).toEqual(['profiles_referral_code_valid', ...getTableConfig(runtimeProfiles).checks.map(c => c.name)]);
});

it('makes Drizzle Kit generate additive rollout columns and referrals, not destructive profile changes', async () => {
  const { generateDrizzleJson, generateMigration } = await import('drizzle-kit/api');
  const before = generateDrizzleJson(runtimeSchema);
  const after = generateDrizzleJson(migrationSchema, before.id);
  const statements = await generateMigration(before, after);
  const migration = statements.join('\n');
  expect(migration).toContain('ADD COLUMN "show_day_rating" boolean DEFAULT true NOT NULL');
  expect(migration).toContain('ADD COLUMN "referral_code" text');
  expect(migration).toContain('CREATE TABLE "referrals"');
  expect(migration).not.toContain('DROP');
  // Importing drizzle-kit is slow under the full parallel suite; 5 s timed out at the merge gate.
}, 30_000);
