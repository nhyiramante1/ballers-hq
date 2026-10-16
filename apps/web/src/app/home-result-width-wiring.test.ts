import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Home lead result width', () => {
  it('uses the full poster for an empty Home, retaining the small strip below an upcoming match', () => {
    const home = readFileSync(join(process.cwd(), 'apps/mobile/src/app/(tabs)/index.tsx'), 'utf8');
    const start = home.indexOf("{state === 'ready' && !next");
    const nextMatch = home.indexOf('{next && (', start);
    const emptyHome = home.slice(start, nextMatch);
    expect(emptyHome).toContain('<HomeResultBanner match={homeResult} timeline={resultTimeline(homeResult.id)} />');
    expect(emptyHome).not.toMatch(/<HomeResultBanner[^>]*(?:compact|posterWidth)/);
    expect(home.slice(nextMatch)).toContain('<HomeResultBanner match={homeResult} compact timeline={resultTimeline(homeResult.id)} />');
  });
});
