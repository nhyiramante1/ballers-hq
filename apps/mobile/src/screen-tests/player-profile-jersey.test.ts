import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

describe('another player profile identity', () => {
  it('lets the jersey own the name and number without repeating them in the crest', () => {
    const screenPath = fileURLToPath(new URL('../app/player/[id].tsx', import.meta.url));
    const source = readFileSync(screenPath, 'utf8');

    expect(source).toContain('<JerseyCard player={player} />');
    expect(source).toContain('<RatingCrest player={player} nameShown={false} />');
    expect(source).not.toContain('const nameLine =');
    expect(source).not.toContain('<Avatar ');
  });
});
