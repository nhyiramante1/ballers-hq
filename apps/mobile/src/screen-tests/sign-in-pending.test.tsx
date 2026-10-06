/**
 * **Only the button you pressed looks pressed — owner 2026-09-26.** *"When I click sign in with Apple
 * the sign in with Google button is like selected/pressed instead."* While Apple is in flight, Google
 * keeps its look; a line says Apple is working, since Apple's button cannot.
 */
import { createMockApi } from '@campus-ball/shared/mock';
import { describe, expect, it, vi } from 'vitest';

const { nothing } = vi.hoisted(() => ({ nothing: () => null }));

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  const { takeStaticScreenState } = await import('@/test-support/static-screen-state');
  const useState = ((initial: unknown) => {
    const next = takeStaticScreenState();
    return next.overridden ? [next.value, () => {}] : actual.useState(initial);
  }) as typeof actual.useState;
  return { ...actual, useState };
});
vi.mock('expo-symbols', () => ({ SymbolView: nothing }));
vi.mock('expo-apple-authentication', () => ({}));
vi.mock('expo-router', async () => {
  const { staticRouter, useStaticRouteParams } = await import('@/test-support/screen-render');
  return { router: staticRouter, useLocalSearchParams: useStaticRouteParams };
});
vi.mock('@/hooks/use-match-api', async () => {
  const { useStaticMatchApi } = await import('@/test-support/screen-render');
  return { useMatchApi: useStaticMatchApi };
});
vi.mock('@/providers/auth-session-provider', async () => {
  const { useStaticAuthClient } = await import('@/test-support/screen-render');
  return { useAuthClient: useStaticAuthClient };
});
vi.mock('@/providers/experience-mode-provider', async () => {
  const { useStaticExperienceMode } = await import('@/test-support/screen-render');
  return { useExperienceMode: useStaticExperienceMode };
});

import SignInScreen from '@/app/sign-in';
import { renderStaticScreen } from '@/test-support/screen-render';

const api = createMockApi();
// A production build: the local browser preview (development, no API URL) disables both buttons,
// which would hide the rule under test.
vi.stubGlobal('__DEV__', false);

/** State in declaration order: pending, error. */
function render(pending: 'apple' | 'google' | null) {
  return renderStaticScreen(SignInScreen, { api, pathname: '/sign-in', state: [pending, null] });
}

/** The opening tag of the element labelled `label`. */
function tagFor(markup: string, label: string): string {
  const match = markup.match(new RegExp(`<[^>]*aria-label="${label}"[^>]*>`));
  if (!match) throw new Error(`no element labelled ${label}`);
  return match[0];
}

function styleFor(tag: string): string {
  return tag.match(/style="([^"]*)"/)?.[1] ?? '';
}

describe('the sign-in buttons while a sign-in is in flight', () => {
  it('keeps Google looking exactly as it did while Apple is in flight', () => {
    const applePending = tagFor(render('apple'), 'Continue with Google');
    const idle = tagFor(render(null), 'Continue with Google');
    expect(styleFor(applePending)).toBe(styleFor(idle));
    expect(applePending).toContain('aria-disabled="true"');
    expect(idle).not.toContain('aria-disabled="true"');
  });

  it('says Apple is working', () => {
    expect(render('apple')).toContain('Continuing with Apple…');
    expect(render(null)).not.toContain('Continuing with Apple…');
  });

  it('still dims Google, labelled Opening…, while Google itself is in flight', () => {
    const markup = render('google');
    const googleInFlight = tagFor(markup, 'Opening…');
    const idle = tagFor(render(null), 'Continue with Google').replace('Continue with Google', 'Opening…');
    expect(googleInFlight).toContain('aria-disabled="true"');
    expect(googleInFlight).not.toBe(idle);
    expect(markup).not.toContain('Continuing with Apple…');
  });

});
