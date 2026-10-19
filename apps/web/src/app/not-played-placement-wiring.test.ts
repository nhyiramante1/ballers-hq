import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('not-played control placement', () => {
  // Owner, 2026-10-18: Rate players leads a finished match; "This match didn't happen" sits at the bottom.
  it('renders the mark/undo control after the result and lineup, just above Match details', () => {
    const screen = readFileSync(join(process.cwd(), 'apps/mobile/src/app/match/[id].tsx'), 'utf8');
    const control = screen.indexOf('<Section title="Match played status">');
    expect(control).toBeGreaterThan(screen.indexOf('{promoteRating && !matchRevealAvailable(match) && ratingPanel}'));
    expect(control).toBeGreaterThan(screen.indexOf('<MatchRevealBlock'));
    expect(control).toBeLessThan(screen.indexOf('<Section title="Match details">'));
  });
});
