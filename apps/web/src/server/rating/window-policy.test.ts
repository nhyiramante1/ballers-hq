import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it.each([
  'apps/web/src/server/rating/service.ts',
  'apps/web/src/server/rating/window-backfill.ts',
  'apps/web/src/server/match/full-time.ts',
  'apps/web/src/server/match/add-player.ts',
  'apps/web/src/server/match/service.ts',
  'apps/web/src/server/match/open-ended-rollout.ts',
  'apps/mobile/src/view-models/home-result-banner.ts',
  'apps/mobile/src/app/rate/[id].tsx',
  'packages/shared/src/match-rules/index.ts',
  'packages/shared/src/mock/index.ts',
])('%s consumes the shared rating-window constant instead of declaring its own', path => {
  const source = readFileSync(new URL(`../../../../../${path}`, import.meta.url), 'utf8');
  expect(source).toMatch(/import \{ RATING_WINDOW_MS \} from ['"](?:@campus-ball\/shared|\.\.\/types)['"]/);
  expect(source).not.toMatch(/(?:const|let) RATING_WINDOW_MS\s*=/);
});

it('does not change the separate twenty-four-hour result-dispute policy', () => {
  const server = readFileSync(new URL('../match/result.ts', import.meta.url), 'utf8');
  const mock = readFileSync(new URL('../../../../../packages/shared/src/mock/index.ts', import.meta.url), 'utf8');
  for (const source of [server, mock]) expect(source).toContain('RESULT_CHALLENGE_MS = 24 * 60 * 60 * 1_000');
});
