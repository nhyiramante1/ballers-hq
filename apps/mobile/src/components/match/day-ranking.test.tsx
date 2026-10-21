import { renderToStaticMarkup } from 'react-dom/server';
import { StyleSheet } from 'react-native';
import { expect, it, vi } from 'vitest';
import { DayRanking, DayRankingContent, DayRankingRow } from './day-ranking';

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('expo-router', () => ({ router: { push } }));
vi.mock('@/hooks/use-theme', async () => {
  const { Colors } = await import('@/constants/theme');
  return { useTheme: () => Colors.dark };
});

vi.mock('expo-symbols', () => ({ SymbolView: () => null }));

it('renders places, hidden scores, own scores and unranked players without inventing scores', () => {
  const html = renderToStaticMarkup(<DayRankingContent expanded onToggle={() => {}} rows={[
    { matchPlayerId: 'a', userId: 'a', displayName: 'First', rank: 1, score: 8.6, hidden: false, isViewer: false },
    { matchPlayerId: 'b', userId: 'b', displayName: 'Private', rank: 2, score: null, hidden: true, isViewer: false },
    { matchPlayerId: 'c', userId: 'c', displayName: 'My name', rank: 2, score: 8.2, hidden: true, isViewer: true },
    { matchPlayerId: 'd', userId: 'd', displayName: 'Unqualified', rank: null, score: null, hidden: false, isViewer: false },
  ]} />);
  expect(html).toContain('Full ranking');
  expect(html).toContain('profile, place 2, Hidden');
  expect(html).toContain('profile, place 2, you, 82');
  expect(html).not.toContain(' (you)');
  expect(html).toContain('day-ranking-you-c');
  expect(html).not.toContain('day-ranking-you-a');
  expect(html).toContain('★');
  expect(html).toContain('aria-hidden="true"');
  expect(html).toContain('profile, unranked, Not enough ratings');
  expect(html).toContain('>86<');
  expect(html).toContain('>82<');
  expect(html.indexOf('First')).toBeLessThan(html.indexOf('Unqualified'));
});

const roster = (viewer = 1) => Array.from({ length: 22 }, (_, index) => ({
  matchPlayerId: `row-${index + 1}`, userId: `user-${index + 1}`, displayName: `Player ${index + 1}`,
  rank: index < 20 ? index + 1 : null, score: index < 20 ? 9.9 - index / 10 : null,
  hidden: false, isViewer: index + 1 === viewer,
}));

it('defaults to five ranked rows and labels the actual full count', () => {
  const html = renderToStaticMarkup(<DayRanking rows={roster()} />);
  expect(html.match(/data-testid="day-ranking-row-/g)).toHaveLength(5);
  expect(html).toContain('Show all 22');
  expect(html).toContain('aria-expanded="false"');
  expect(html).not.toContain('day-ranking-gap');
  expect(html).not.toContain('Not enough ratings');
});

it('keeps the ranked viewer in 14th below the top five with a gap', () => {
  const html = renderToStaticMarkup(<DayRanking rows={roster(14)} />);
  expect(html.match(/data-testid="day-ranking-row-/g)).toHaveLength(6);
  expect(html).toContain('day-ranking-gap');
  expect(html).toContain('profile, place 14, you, 86');
  expect(html).toContain('day-ranking-you-row-14');
  expect(html).not.toContain('day-ranking-row-6"');
  expect(html).not.toContain('day-ranking-row-21"');
});

it('shows all ranked and unranked players only when expanded, including an unranked viewer', () => {
  const rows = roster(22);
  const collapsed = renderToStaticMarkup(<DayRanking rows={rows} />);
  expect(collapsed).not.toContain('day-ranking-row-22"');
  const expanded = renderToStaticMarkup(<DayRankingContent rows={rows} expanded onToggle={() => {}} />);
  expect(expanded.match(/data-testid="day-ranking-row-/g)).toHaveLength(22);
  expect(expanded).toContain('profile, unranked, you, Not enough ratings');
  expect(expanded).toContain('day-ranking-you-row-22');
  expect(expanded).toContain('Show less');
  expect(expanded).toContain('aria-expanded="true"');
  expect(expanded).not.toContain('day-ranking-gap');
});

it('does not offer expansion when every row is already shown', () => {
  const html = renderToStaticMarkup(<DayRanking rows={roster().slice(0, 4)} />);
  expect(html).not.toContain('Show all');
  expect(html.match(/data-testid="day-ranking-row-/g)).toHaveLength(4);
});

it('is absent on older servers and until a ranking is available', () => {
  for (const rows of [undefined, null, []]) expect(renderToStaticMarkup(<DayRanking rows={rows} />)).toBe('');
});

it('opens the user profile, never the match-player id, only on a tap', () => {
  push.mockClear();
  const row = { ...roster()[0]!, matchPlayerId: 'match-entry', userId: 'profile-user', displayName: 'Marcus Hale' };
  const output = DayRankingRow({ row });
  const html = renderToStaticMarkup(output);
  expect(push).not.toHaveBeenCalled();
  expect(output.props.accessibilityRole).toBe('link');
  expect(output.props.accessibilityLabel).toBe("View Marcus Hale's profile, place 1, you, 99");
  expect(html).toContain('day-ranking-chevron-match-entry');
  output.props.onPress();
  expect(push).toHaveBeenCalledExactlyOnceWith('/player/profile-user');
});

it.each([null, undefined, ''])('leaves a row without a usable user id inert (%s)', userId => {
  const row = { ...roster()[0]!, userId: userId as string | null };
  const output = DayRankingRow({ row });
  const html = renderToStaticMarkup(output);
  expect(output.props.onPress).toBeUndefined();
  expect(output.props.accessibilityRole).toBeUndefined();
  expect(typeof output.props.style).not.toBe('function');
  expect(html).not.toContain('day-ranking-chevron-');
  expect(html).not.toContain('role="link"');
});

it('makes hidden and unranked registered players reachable without exposing a score', () => {
  for (const rank of [2, null]) {
    const output = DayRankingRow({ row: { ...roster()[1]!, rank, score: null, hidden: true } });
    expect(output.props.accessibilityLabel).toContain(rank === null ? 'Not enough ratings' : 'Hidden');
    push.mockClear();
    output.props.onPress();
    expect(push).toHaveBeenCalledExactlyOnceWith('/player/user-2');
  }
});

it('retains the viewer star and highlight while providing a pressed treatment and a legal target', () => {
  const output = DayRankingRow({ row: roster()[0]! });
  const html = renderToStaticMarkup(output);
  const idle = StyleSheet.flatten(output.props.style({ pressed: false }));
  const pressed = StyleSheet.flatten(output.props.style({ pressed: true }));
  expect(html).toContain('day-ranking-you-row-1');
  expect(output.props.accessibilityLabel).toContain(', you,');
  expect(idle.minHeight).toBeGreaterThanOrEqual(44);
  expect(idle.backgroundColor).toBeTruthy();
  expect(pressed.borderColor).toBe(idle.borderColor);
  expect(pressed.opacity).toBeLessThan(1);
});
