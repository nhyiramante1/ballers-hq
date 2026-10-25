/// <reference types="node" />
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AppRegistry } from 'react-native';
import { expect, it, vi } from 'vitest';
import { createMockApi } from '@campus-ball/shared/mock';
import { RecruitingPanel, RecruitingRules } from './recruiting-panel';
import { AlertDialogSurface } from '@/components/ui/alert-dialog';
import { RecruitingHomeHint, RECRUITING_ANNOUNCEMENT_COPY, RECRUITING_ANNOUNCEMENT_TITLE } from './recruiting-announcement';
import { RatingCrest } from '@/components/player/rating-crest';
import { Colors } from '@/constants/theme';
import { recruitingCredit } from '@campus-ball/shared/rating/recruiting';

const theme = vi.hoisted(() => ({ mode: 'light' as 'light' | 'dark' }));
vi.mock('expo-symbols', () => ({ SymbolView: () => null }));
vi.mock('expo-image', async () => {
  const { readFileSync } = await import('node:fs');
  const source = `data:image/webp;base64,${readFileSync(new URL('../../../assets/images/og-badge.webp', import.meta.url)).toString('base64')}`;
  return { Image: ({ style }: { style: import('react').CSSProperties }) => <img src={source} alt="" style={style} /> };
});
vi.mock('expo-router', () => ({ router: {}, useFocusEffect: () => {} }));
vi.mock('@/providers/experience-mode-provider', () => ({ useExperienceMode: () => ({ mode: 'real' }) }));
vi.mock('@/hooks/use-theme', async () => {
  const { Colors } = await import('@/constants/theme');
  return { useTheme: () => Colors[theme.mode] };
});

it('renders the real transparency, badge choice, and announcement surfaces at 393px in both themes', async () => {
  const noop = () => {};
  const credit = recruitingCredit([{ score: 85.4, rawEngineScore: 85.4 + 5.75 * 49 / 80, raterCount: 3 }], 2);
  const profile = { ...await createMockApi().me(), avatarUrl: null, displayedBadge: 'recruiter' as const,
    recruiting: { code: 'ABC234', qualifiedCount: 2, latenessLost: 5.75, restored: 4, banked: 0,
      invitesToNextRating: credit.invitesToNextRating, targetRating: credit.targetRating,
      invitesToRecoverAll: credit.invitesToRecoverAll, earnedBadges: ['founder', 'recruiter'] as const } };
  // A mutable array matches the JSON API contract.
  const p = { ...profile, recruiting: { ...profile.recruiting, earnedBadges: [...profile.recruiting.earnedBadges] } };
  for (const mode of ['light', 'dark'] as const) {
    theme.mode = mode;
    const popup = AlertDialogSurface({ title: RECRUITING_ANNOUNCEMENT_TITLE, message: RECRUITING_ANNOUNCEMENT_COPY,
      footnote: <RecruitingHomeHint onOpen={noop} />,
      wide: false, availableHeight: 800, actions: [
        { label: 'See my restored points', emphasis: 'preferred', onPress: noop },
        { label: 'Share my code', onPress: noop }, { label: 'Maybe later', onPress: noop },
      ] });
    // Unwrap only Modal's portal for server rendering; all its real sheet children/styles remain.
    const popupContent = (popup as ReactElement<{ children: ReactElement }>).props.children;
    const views = {
      transparency: () => <RecruitingPanel profile={p} pending={false} onShare={noop} onChoose={noop} />,
      'cap-reached': () => <RecruitingPanel profile={{ ...p, recruiting: { ...p.recruiting,
        restored: 5.75, banked: 0.25, qualifiedCount: 3, invitesToNextRating: null, targetRating: null, invitesToRecoverAll: 0 } }} pending={false} onShare={noop} onChoose={noop} />,
      'no-losses': () => <RecruitingPanel profile={{ ...p, recruiting: { ...p.recruiting,
        latenessLost: 0, restored: 0, banked: 4, invitesToNextRating: null, targetRating: null, invitesToRecoverAll: 0 } }} pending={false} onShare={noop} onChoose={noop} />,
      popup: () => popupContent,
      badge: () => <RatingCrest player={p} />,
    };
    for (const [name, component] of Object.entries(views)) {
      AppRegistry.registerComponent('recruiting-preview', () => component);
      const registry = AppRegistry as typeof AppRegistry & { getApplication(key: string, options: object): { element: ReactElement; getStyleElement(): ReactElement } };
      const { element, getStyleElement } = registry.getApplication('recruiting-preview', {});
      const html = renderToStaticMarkup(element).replace(/<!-- -->/g, '');
      if (name === 'transparency') {
        for (const text of ['ABC234', 'Restored by recruiting', '2/2 recruits', 'Displayed badge', 'How this works']) expect(html).toContain(text);
        expect(html).not.toContain('Banked credit:');
        expect(html).toContain('day-rating points');
        expect(html).not.toContain('not a bonus');
        expect(html).toContain('1 more invite to reach 83');
        const rules = renderToStaticMarkup(<RecruitingRules profile={p} />);
        expect(rules).toContain('Banked credit:');
        expect(rules).toContain('punctuality stay unchanged');
      }
      if (name === 'cap-reached') {
        expect(html).toContain('All your lateness points have been returned.');
        expect(html).not.toContain('Invite a player');
        expect(html).not.toContain('back per recruit');
      }
      if (name === 'no-losses') {
        expect(html).toContain('Nothing to win back.');
        expect(html).not.toContain('Invite a player');
        expect(html).not.toContain('back per recruit');
      }
      if (name === 'popup') {
        expect(html).toContain('2 recruits earn'); expect(html).toContain('Share my code'); expect(html).not.toContain('Not a bonus');
        expect(html).toContain('Find it on Home, above your name');
        expect(html).toContain('recruiting-home-shortcut-surface');
        expect(html).toContain('recruiting-unseen-dot');
        expect(html).toContain('See my restored points');
      }
      if (name === 'badge') { expect(html).toContain('aria-label="Recruiter"'); expect(html).not.toContain('aria-label="Founding member"'); }
      const output = process.env.RECRUITING_REVIEW_DIR;
      if (output) {
        mkdirSync(output, { recursive: true });
        writeFileSync(join(output, `${name}-${mode}.html`), `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${renderToStaticMarkup(getStyleElement())}<style>html,body{margin:0;background:${Colors[mode].background};font-family:system-ui}body{box-sizing:border-box;width:393px;${name === 'popup' ? '' : 'padding:24px;'}}#root{display:flex;flex-direction:column;min-height:852px}</style></head><body><div id="root">${html}</div></body></html>`);
      }
    }
  }
});
