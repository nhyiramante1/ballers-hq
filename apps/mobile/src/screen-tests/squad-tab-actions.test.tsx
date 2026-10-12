/**
 * **The Squad tab's actions, proved at the screen — owner 2026-09-25.**
 *
 * The header had Invite, Find and Manage, and Invite and Manage opened the same screen. Now: Invite
 * (its own screen) and a gear for Manage; joining or starting a squad lives on the squad card, which
 * is always shown once there is a squad; with no squad, neither header action is offered and one
 * "Join or start a squad" action is. This replaces the Squad tab's half of CV-95's source guard,
 * which asserted the card was *hidden* at one squad — the opposite of what the owner now wants.
 */
import type { MatchDetail, Squad } from '@campus-ball/shared/contract';
import { createMockApi } from '@campus-ball/shared/mock';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { nothing } = vi.hoisted(() => ({ nothing: () => null }));
let wideWeb = false;

vi.mock('@/hooks/use-wide-web-layout', () => ({ useWideWebLayout: () => wideWeb }));

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  const { takeStaticScreenState } = await import('@/test-support/static-screen-state');
  const useState = ((initial: unknown) => {
    const next = takeStaticScreenState();
    return next.overridden ? [next.value, () => {}] : actual.useState(initial);
  }) as typeof actual.useState;
  return { ...actual, useState };
});

vi.mock('expo-image', () => ({ Image: nothing }));
vi.mock('expo-symbols', () => ({ SymbolView: nothing }));
vi.mock('expo-blur', () => ({ BlurView: nothing }));
vi.mock('expo-router', async () => {
  const { staticRouter, useStaticRouteParams, useStaticPathname } = await import('@/test-support/screen-render');
  return {
    router: staticRouter,
    useLocalSearchParams: useStaticRouteParams,
    usePathname: useStaticPathname,
    useFocusEffect: () => {},
  };
});
vi.mock('@/hooks/use-match-api', async () => {
  const { useStaticMatchApi } = await import('@/test-support/screen-render');
  return { useMatchApi: useStaticMatchApi };
});
vi.mock('@/providers/experience-mode-provider', async () => {
  const { useStaticExperienceMode } = await import('@/test-support/screen-render');
  return { useExperienceMode: useStaticExperienceMode };
});
vi.mock('@/lib/selected-squad-store', () => ({ readSelectedSquad: vi.fn(), writeSelectedSquad: vi.fn() }));
vi.mock('@/components/ui/loading-ball', () => ({ CenteredLoadingScreen: nothing, LoadingBall: nothing }));
vi.mock('@/components/squad/squad-next-match', () => ({ SquadNextMatch: nothing }));
vi.mock('@/components/player/player-badge', () => ({ PlayerBadge: nothing }));

import SquadScreen from '@/app/(tabs)/squad';
import { renderStaticScreen, USE_INITIAL_SCREEN_STATE } from '@/test-support/screen-render';

const initial = USE_INITIAL_SCREEN_STATE;
const api = createMockApi();

/** The mock viewer's real squad, plus a second made from it for the several-squads case. */
async function squads(): Promise<Squad[]> {
  const [first] = await api.listMySquads();
  if (!first) throw new Error('the mock viewer needs a squad');
  return [first, { ...first, id: `${first.id}-second`, name: 'Second Squad FC', handle: 'second-squad-fc' }];
}

/**
 * State in declaration order: `useBlockedIds`'s set, then members, matches, mine, selectedId,
 * viewerId, view, showAllUpcoming, showAllRecent, loading, error, signedOut, refreshing.
 */
function render(mine: Squad[], selectedId: string | null, matches: MatchDetail[] = []) {
  return renderStaticScreen(SquadScreen, {
    api,
    pathname: '/squad',
    state: [
      initial,
      [], matches, mine, selectedId, initial,
      'overview', initial, initial,
      false, initial, initial, initial,
    ],
  });
}

afterEach(() => {
  wideWeb = false;
});

describe('the Squad tab header and squad card', () => {
  it('offers Invite and a Manage gear, and no Find, when you have a squad', async () => {
    const [one] = await squads();
    const markup = render([one!], one!.id);

    expect(markup).toContain('>Invite<');
    expect(markup).toContain('aria-label="Manage this squad"');
    expect(markup).not.toContain('>Find<');
    expect(markup).not.toContain('>Manage<');
  });

  it('shows the squad card at one squad, leading to join or start rather than a switch', async () => {
    const [one] = await squads();
    const markup = render([one!], one!.id);

    expect(markup).toContain(one!.name);
    expect(markup).toContain('Join or start');
    expect(markup).not.toContain('>Change<');
  });

  it('keeps Change for several squads', async () => {
    const mine = await squads();
    const markup = render(mine, mine[0]!.id);

    expect(markup).toContain('>Change<');
    expect(markup).not.toContain('>Join or start<');
  });

  it('offers only "Join or start a squad" when you have none', () => {
    const markup = render([], null);

    // The button's own label — the sentence above it also begins "Join or start a squad".
    expect(markup).toMatch(/>Join or start a squad</);
    expect(markup).not.toContain('>Invite<');
    expect(markup).not.toContain('aria-label="Manage this squad"');
  });
});

describe('the Squad tab in the wide web shell', () => {
  it('uses the shared leading-control row for the narrow view switch', async () => {
    const [one] = await squads();
    const markup = render([one!], one!.id);

    expect(markup).toContain('role="tablist"');
    expect(markup.indexOf('role="tablist"')).toBeLessThan(markup.indexOf('>SQUAD<'));
  });

  it('keeps the view switch in the content column on wide web', async () => {
    const [one] = await squads();
    wideWeb = true;
    const markup = render([one!], one!.id);

    expect(markup.indexOf('role="tablist"')).toBeGreaterThan(markup.indexOf('>SQUAD<'));
  });

  it('puts the record immediately after Next match on narrow screens', async () => {
    const [one] = await squads();
    const [summary] = await api.listMatches();
    if (!one || !summary) throw new Error('the demo needs a squad and a match');
    const next = await api.getMatch(summary.id);
    const markup = render([one], one.id, [next]);

    expect(markup.indexOf('>Next match<')).toBeLessThan(markup.indexOf('>SQUAD RECORD<'));
    expect(markup.indexOf('>SQUAD RECORD<')).toBeLessThan(markup.indexOf('>Upcoming<'));
  });

  it('puts the record below Upcoming in the wide main column', async () => {
    const [one] = await squads();
    wideWeb = true;
    const markup = render([one!], one!.id);

    expect(markup.indexOf('>Upcoming<')).toBeLessThan(markup.indexOf('>SQUAD RECORD<'));
    expect(markup.indexOf('>SQUAD RECORD<')).toBeLessThan(markup.indexOf('>Squad members<'));
  });

  it('moves next match, Invite, Manage and reliability into one context rail', async () => {
    const [one] = await squads();
    const [summary] = await api.listMatches();
    if (!one || !summary) throw new Error('the demo needs a squad and a match');
    const next = await api.getMatch(summary.id);
    wideWeb = true;

    const markup = render([one], one.id, [next]);

    expect(markup).toContain('aria-label="Squad context"');
    expect(markup).toContain('>NEXT MATCH<');
    expect(markup).toContain('aria-label="Invite players"');
    expect(markup).toContain('aria-label="Manage squad"');
    expect(markup).toContain('>RELIABILITY<');
    expect(markup).not.toContain('aria-label="Invite a player to this squad"');
    expect(markup).not.toContain('aria-label="Manage this squad"');
    expect(markup).not.toContain('>Next match<');
  });

  it('leaves the narrow hierarchy unchanged', async () => {
    const [one] = await squads();
    const [summary] = await api.listMatches();
    if (!one || !summary) throw new Error('the demo needs a squad and a match');
    const next = await api.getMatch(summary.id);

    const markup = render([one], one.id, [next]);

    expect(markup).not.toContain('aria-label="Squad context"');
    expect(markup).toContain('aria-label="Invite a player to this squad"');
    expect(markup).toContain('aria-label="Manage this squad"');
    expect(markup).toContain('>Next match<');
    expect(markup).not.toContain('>NEXT MATCH<');
  });
});
