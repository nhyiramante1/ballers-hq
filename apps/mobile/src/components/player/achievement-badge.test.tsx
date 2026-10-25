import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { AchievementBadge, achievementBadge } from './achievement-badge';
vi.mock('expo-image', () => ({ Image: () => <span /> }));

it('preserves the old-server OG meaning and honors explicit empty or selected badge fields', () => {
  const og = { isFoundingMember: true, ogBadgeRevealedAt: '2026-09-01T12:00:00Z' };
  expect(achievementBadge(og)).toBe('founder');
  expect(achievementBadge({ ...og, displayedBadge: null })).toBeNull();
  expect(achievementBadge({ ...og, displayedBadge: 'recruiter' })).toBe('recruiter');
  expect(achievementBadge({ isFoundingMember: true, ogBadgeRevealedAt: null })).toBeNull();
});
it.each(['founder', 'recruiter', null] as const)('renders at most one achievement for a roster or lineup (%s)', displayedBadge => {
  const html = renderToStaticMarkup(<AchievementBadge player={{ displayedBadge }} size="xs" />);
  expect(html.match(/aria-label="(?:Founding member|Recruiter)"/g)?.length ?? 0).toBe(displayedBadge ? 1 : 0);
  if (displayedBadge === 'recruiter') expect(html).not.toContain('Founding member');
});
