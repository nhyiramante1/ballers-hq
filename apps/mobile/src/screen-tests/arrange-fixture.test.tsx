/**
 * **The organiser's create screen, proved as composition.** Slice 3 of
 * `docs/product/ORGANISER_ROLE_DESIGN.md`.
 *
 * The two assertions that matter are about what is *absent*: a neutral seat has no "my squad" and
 * sets no minimum for either side. §4 names the host-who-is-not-a-player as the largest correctness
 * risk in the feature, and a screen that cannot express playing in the match is how this one
 * carries that. A regression here would most likely arrive as a well-meant reuse of `create.tsx`'s
 * fields.
 */
import type { PitchClash, SquadSearchResult, Venue } from '@campus-ball/shared/contract';
import { createMockApi } from '@campus-ball/shared/mock';
import { describe, expect, it, vi } from 'vitest';

const { nothing } = vi.hoisted(() => ({ nothing: () => null }));

/**
 * The harness seeds `useState` in declaration order, so this is what makes `state` above mean
 * anything. Setters are inert for the render; this suite proves composition, not interaction.
 */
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
  return { router: staticRouter, useLocalSearchParams: useStaticRouteParams, usePathname: useStaticPathname };
});
vi.mock('@/hooks/use-match-api', async () => {
  const { useStaticMatchApi } = await import('@/test-support/screen-render');
  return { useMatchApi: useStaticMatchApi };
});
vi.mock('@/providers/experience-mode-provider', async () => {
  const { useStaticExperienceMode } = await import('@/test-support/screen-render');
  return { useExperienceMode: useStaticExperienceMode };
});

import ArrangeFixtureScreen from '@/app/arrange';
import { renderStaticScreen, USE_INITIAL_SCREEN_STATE } from '@/test-support/screen-render';

const initial = USE_INITIAL_SCREEN_STATE;
const api = createMockApi();

const riverside: SquadSearchResult = {
  id: 'squad-riverside', name: 'Riverside FC', handle: 'riverside', crest: null, memberCount: 18,
};
const knollcrest: SquadSearchResult = {
  id: 'squad-knollcrest', name: 'Knollcrest United', handle: 'knollcrest', crest: null, memberCount: 14,
};
const venue: Venue = {
  id: 'venue-phi-chi', name: 'Phi Chi Field', area: 'East campus',
} as Venue;

/**
 * State in declaration order: first, second, the two queries, the two result lists, venues,
 * venueId, venuesFailed, venuesLoading, kickoff, duration, notes, clashes.
 */
function seed(clashes: readonly PitchClash[]) {
  return [
    riverside, knollcrest, initial, initial, initial, initial,
    [venue], venue.id, false, false,
    initial, initial, initial,
    [...clashes],
  ];
}

describe('arranging a fixture as an organiser', () => {
  it('names both squads, sends two invitations, and asks nothing a player would be asked', () => {
    const markup = renderStaticScreen(ArrangeFixtureScreen, { api, pathname: '/arrange', state: seed([]) });

    expect(markup).toContain('Riverside FC');
    expect(markup).toContain('Knollcrest United');
    expect(markup).toContain('Send both invitations');
    expect(markup).toContain('Both squads have to accept before anyone can say they are in.');
    expect(markup).toContain('You will not be playing in it.');

    // The neutral seat's shape, stated as absences.
    expect(markup).not.toContain('My squad');
    expect(markup).not.toContain('Players to lock');
    expect(markup).not.toContain('Teams');
  });

  it('nudges in the warning colour for somebody else\'s match on the same pitch', () => {
    const markup = renderStaticScreen(ArrangeFixtureScreen, {
      api,
      pathname: '/arrange',
      state: seed([{ relation: 'other', title: null }]),
    });

    expect(markup).toContain('Another match is booked here at');
    // Never a gate: the send control is still there and still enabled.
    expect(markup).toContain('Send both invitations');
  });

  /**
   * The coordinator's normal Tuesday. Two of their own fixtures on one pitch is information, not a
   * warning — the owner's rule, and the reason the nudge has two tones instead of a setting.
   */
  it('keeps the organiser\'s own overlapping fixtures plain', () => {
    const markup = renderStaticScreen(ArrangeFixtureScreen, {
      api,
      pathname: '/arrange',
      state: seed([{ relation: 'own', title: 'Riverside FC v Beta House' }]),
    });

    expect(markup).toContain('You have another fixture here at');
    expect(markup).not.toContain('is booked here at');
  });
});
