import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const MOBILE = (...parts: string[]) => join(process.cwd(), 'apps', 'mobile', 'src', ...parts);
const read = (...parts: string[]) => readFileSync(MOBILE(...parts), 'utf8');

/**
 * Owner, 2026-09-29, after the first real match: check-in is asked first while it is open, on Home and
 * the match screen, one tap from the call; and Call a match requires no role unless the organiser picks one.
 * The rule is proved in `check-in-prompt.test.ts`; these guard that the screens reach it.
 */
describe('the check-in call is wired into the screens', () => {
  it('leads the match screen and Home, and one tap starts the check-in', () => {
    const match = read('app', 'match', '[id].tsx');
    expect(match).toMatch(/<Screen pinnedHeader=\{pinnedHeader\}>\s*\{checkInCall && \(\s*<CheckInCallout/);
    expect(match).toContain('/check-in/${match.id}?start=1');
    expect(read('app', '(tabs)', 'index.tsx')).toMatch(/<HomeCheckInCall match=\{next\} \/>\s*<SquadNextMatch/);
    expect(read('components', 'match', 'home-check-in-call.tsx')).toContain('?start=1');
    const checkIn = read('app', 'check-in', '[id].tsx');
    expect(checkIn).toContain("start !== '1'");
    expect(checkIn).toContain('autoStarted.current = true');
  });

  it('does not pre-select the ball on Call a match', () => {
    expect(read('app', 'create.tsx')).toContain('useState<RoleKind[]>([])');
  });
});
