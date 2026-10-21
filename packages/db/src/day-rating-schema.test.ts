import { expect, it } from 'vitest';
import { getTableColumns } from 'drizzle-orm';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { profiles as runtimeProfiles } from './schema';
import { profiles as migrationProfiles } from './migration-schema';
import * as runtimeSchema from './schema';
import * as migrationSchema from './migration-schema';

it('keeps runtime profile queries safe before migration while Kit retains the full desired schema', () => {
  const runtime = getTableColumns(runtimeProfiles), desired = getTableColumns(migrationProfiles);
  expect(Object.keys(desired)).toEqual([...Object.keys(runtime), 'showDayRating']);
  expect(desired.showDayRating).toMatchObject({ name: 'show_day_rating', notNull: true, default: true });
  expect(getTableConfig(migrationProfiles).checks.map(c => c.name)).toEqual(getTableConfig(runtimeProfiles).checks.map(c => c.name));
});

it('makes Drizzle Kit generate only the additive preference column, not destructive profile changes', async () => {
  const { generateDrizzleJson, generateMigration } = await import('drizzle-kit/api');
  const before = generateDrizzleJson(runtimeSchema);
  const after = generateDrizzleJson(migrationSchema, before.id);
  const statements = await generateMigration(before, after);
  expect(statements).toHaveLength(1);
  expect(statements[0]).toContain('ADD COLUMN "show_day_rating" boolean DEFAULT true NOT NULL');
  expect(statements[0]).not.toContain('DROP');
  // Importing drizzle-kit is slow under the full parallel suite; 5 s timed out at the merge gate.
}, 30_000);
