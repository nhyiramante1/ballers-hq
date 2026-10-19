import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Home lead result width', () => {
  // #268 (owner option B): Home shows exactly one full-width result card, the latest played match,
  // below the current match when there is one. No compact strip, no fixed poster width.
  it('shows one full-width latest-played card and never a compact second one', () => {
    const home = readFileSync(join(process.cwd(), 'apps/mobile/src/app/(tabs)/index.tsx'), 'utf8');
    expect(home.match(/<HomeResultBanner[\s>]/g)).toHaveLength(1);
    expect(home).toContain('<HomeResultBanner match={resultDetail ?? homeResult} timeline={resultTimeline(homeResult.id)} showRatingCard={!promoteRating} />');
    expect(home).not.toMatch(/<HomeResultBanner[^>]*(?:compact|posterWidth)/);
    expect(home.indexOf('home-current-match')).toBeLessThan(home.indexOf('<HomeResultBanner'));
  });
});
