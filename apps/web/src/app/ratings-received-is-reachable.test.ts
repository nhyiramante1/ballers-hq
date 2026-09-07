import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const mobile = (...parts: string[]) =>
  readFileSync(join(process.cwd(), 'apps', 'mobile', 'src', ...parts), 'utf8');

describe('ratings received is reachable — CV-161', () => {
  it('opens the dedicated screen from the revealed match result', () => {
    const matchDetail = mobile('app', 'match', '[id].tsx');
    expect(matchDetail).toContain('See who rated you');
    expect(matchDetail).toContain('`/ratings-received/${match.id}`');
  });

  it('gates the names screen on the revealed-result helper and renders its names', () => {
    const screen = mobile('app', 'ratings-received', '[id].tsx');
    expect(screen).toContain('revealedRaterNames(match?.ratingReceived ?? null)');
    expect(screen).toContain('names.map((name, index)');
    expect(screen).toContain('Scores stay anonymous.');
    expect(screen).not.toContain('averageStars');
  });
});
