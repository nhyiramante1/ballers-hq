import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const mobile = (...parts: string[]) => join(process.cwd(), 'apps', 'mobile', 'src', ...parts);
const cards = readFileSync(mobile('components', 'organiser', 'format-card.tsx'), 'utf8');
const newCompetition = readFileSync(mobile('app', 'competition', 'new.tsx'), 'utf8');

describe('competition format identity', () => {
  it('gives every format a platform-specific emblem', () => {
    expect(cards).toContain("league: { ios: 'list.number', android: 'leaderboard', web: 'leaderboard' }");
    expect(cards).toContain("knockout: { ios: 'trophy.fill', android: 'emoji_events', web: 'emoji_events' }");
    expect(cards).toContain("single: { ios: 'sportscourt.fill', android: 'sports_soccer', web: 'sports_soccer' }");
    expect(cards).toContain('<SymbolView name={icon}');
  });

  it('wires all three emblems into the new-competition choices', () => {
    expect(newCompetition).toContain('icon={FORMAT_ICONS.league}');
    expect(newCompetition).toContain('icon={FORMAT_ICONS.knockout}');
    expect(newCompetition).toContain('icon={FORMAT_ICONS.single}');
  });

  it('keeps decorative emblems out of the accessibility label', () => {
    expect(cards).toMatch(/icon && \([\s\S]*?accessibilityElementsHidden[\s\S]*?importantForAccessibility="no-hide-descendants"[\s\S]*?<SymbolView/);
  });
});
