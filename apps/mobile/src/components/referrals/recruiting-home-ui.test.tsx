/// <reference types="node" />
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReactElement, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AppRegistry, View } from 'react-native';
import { expect, it, vi } from 'vitest';
import type { MyProfile, MatchDetail } from '@campus-ball/shared/contract';
import { createMockApi } from '@campus-ball/shared/mock';
import { Colors } from '@/constants/theme';

const seams = vi.hoisted(() => ({ viewer: null as MyProfile | null, matches: [] as MatchDetail[], mode: 'light' as 'light' | 'dark' }));
vi.mock('expo-router', () => ({ router: { push: vi.fn() }, useFocusEffect: () => {} }));
vi.mock('expo-symbols', () => ({ SymbolView: () => null }));
vi.mock('expo-image', () => ({ Image: () => null }));
vi.mock('@/providers/app-mode-provider', () => ({ useAppMode: () => ({ appMode: 'playing' }) }));
vi.mock('@/providers/experience-mode-provider', () => ({ useExperienceMode: () => ({ mode: 'real', browseAsGuest: vi.fn() }) }));
vi.mock('@/hooks/use-theme', async () => {
  const { Colors } = await import('@/constants/theme');
  return { useTheme: () => Colors[seams.mode] };
});
vi.mock('@/hooks/use-matches', () => ({ useMatches: () => ({ matches: seams.matches, details: new Map(seams.matches.map(match => [match.id, match])), ensureDetails: vi.fn(),
  viewer: seams.viewer, viewerId: seams.viewer?.id, loading: false, error: null, refresh: vi.fn(), setRsvp: vi.fn() }) }));
vi.mock('@/hooks/use-home-og-reveal', () => ({ useHomeOgReveal: () => {} }));
vi.mock('@/hooks/use-home-timeline-clock', () => ({ useHomeTimelineClock: () => new Date() }));
vi.mock('@/hooks/use-reveal-seen', () => ({ useRevealSeen: () => true }));
vi.mock('@/hooks/use-wide-web-layout', () => ({ useWideWebLayout: () => false }));
vi.mock('@/hooks/use-pull-to-refresh', () => ({ usePullToRefresh: () => ({ stage: 'idle', scrollProps: {} }) }));
vi.mock('@/components/ui/screen', () => ({ Screen: ({ children, leadingControl }: { children?: ReactNode; leadingControl?: ReactNode }) =>
  <View style={{ padding: 24, gap: 24 }}>{leadingControl}{children}</View> }));
vi.mock('@/components/referrals/recruiting-announcement', () => ({ RecruitingAnnouncement: () => null }));
vi.mock('@/dev/home-implementation-preview', () => ({ HomeImplementationPreview: ({ children }: { children?: ReactNode }) => children }));
vi.mock('@/dev/home-redesign-preview', () => ({ HomeRedesignPreview: () => null }));
vi.mock('@/components/ui/loading-ball', () => ({ CenteredLoadingScreen: () => null }));
vi.mock('@/components/home/home-wide-context', () => ({ HomeWideContext: () => null }));
vi.mock('@/components/home/home-reveal-notice', () => ({ HomeRevealNotice: () => null }));
vi.mock('@/components/home/your-run-card', () => ({ YourRunCard: () => null }));
vi.mock('react-native-gesture-handler', () => ({ GestureDetector: ({ children }: { children?: ReactNode }) => children }));
vi.mock('@/components/lineup/use-lineup-drag-gesture', () => ({ useLineupDragGesture: () => null }));
vi.mock('@/hooks/use-pitch-style', () => ({ usePitchStyle: () => ['flat', vi.fn()] }));
import { HomeScreen } from '@/app/(tabs)/index';
import { RecruitingHomeEntry } from './recruiting-home-entry';

it('hides the shortcut for fully returned losses as well as an absent profile', async () => {
  const profile = await createMockApi().me();
  expect(renderToStaticMarkup(<RecruitingHomeEntry profile={null} />)).toBe('');
  expect(renderToStaticMarkup(<RecruitingHomeEntry profile={{ ...profile, recruiting: {
    code: 'ABC234', qualifiedCount: 3, latenessLost: 5, restored: 5, banked: 1, earnedBadges: [], unseenLateness: true,
  } }} />)).toBe('');
});

it('renders actual Home content with/without the server-owned dot and hides the entry at zero', async () => {
  const base = await createMockApi().me();
  const { homeDesignFixtures } = await import('@/dev/home-redesign-fixtures');
  const busy = await homeDesignFixtures('squad');
  for (const scene of ['empty', 'busy'] as const) for (const mode of ['light', 'dark'] as const) for (const state of ['unseen', 'seen', 'zero'] as const) {
    seams.mode = mode;
    seams.matches = scene === 'busy' ? [busy.current, busy.latest, ...busy.history] : [];
    seams.viewer = { ...base, recruiting: { code: 'ABC234', qualifiedCount: 0,
      latenessLost: state === 'zero' ? 0 : 5, restored: 0, banked: 0, earnedBadges: [], unseenLateness: state === 'unseen' } };
    AppRegistry.registerComponent('recruiting-home', () => HomeScreen);
    const registry = AppRegistry as typeof AppRegistry & { getApplication(key: string, options: object): { element: ReactElement; getStyleElement(): ReactElement } };
    const { element, getStyleElement } = registry.getApplication('recruiting-home', {});
    const html = renderToStaticMarkup(element).replace(/<!-- -->/g, '');
    expect(html.includes('Win back lateness points')).toBe(state !== 'zero');
    expect(html.includes('recruiting-unseen-dot')).toBe(state === 'unseen');
    expect(html.includes('recruiting-home-shortcut-surface')).toBe(state !== 'zero');
    if (state !== 'zero') expect(html).toContain('Win back lateness ›');
    expect(html).toContain(scene === 'busy' ? 'PLAYING NOW' : 'No matches upcoming');
    const output = process.env.RECRUITING_HOME_REVIEW_DIR;
    if (output) {
      mkdirSync(output, { recursive: true });
      writeFileSync(join(output, `home-${scene}-${state}-${mode}.html`), `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${renderToStaticMarkup(getStyleElement())}<style>html,body{margin:0;background:${Colors[mode].background};font-family:system-ui}body{box-sizing:border-box;width:393px}</style></head><body>${html}</body></html>`);
    }
  }
});
