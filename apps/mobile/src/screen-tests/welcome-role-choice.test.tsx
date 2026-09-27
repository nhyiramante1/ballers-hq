/**
 * **"How will you use Calvin Ballers?" — owner 2026-09-26.** Two cards, one button, and the way back
 * shown on the same screen. A card only selects; the button commits, and stays shut until a card is
 * picked, so nobody's mode is set by a stray tap.
 */
import { APP_NAME } from '@campus-ball/shared/config';
import { createMockApi } from '@campus-ball/shared/mock';
import { describe, expect, it, vi } from 'vitest';

// Before any import: the screen's modules read it while loading.
const { nothing } = vi.hoisted(() => {
  (globalThis as { __DEV__?: boolean }).__DEV__ = false;
  return { nothing: () => null };
});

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
vi.mock('expo-router', async () => {
  const { staticRouter } = await import('@/test-support/screen-render');
  return { router: staticRouter };
});
vi.mock('@/hooks/use-match-api', async () => {
  const { useStaticMatchApi } = await import('@/test-support/screen-render');
  return { useMatchApi: useStaticMatchApi };
});
vi.mock('@/providers/experience-mode-provider', async () => {
  const { useStaticExperienceMode } = await import('@/test-support/screen-render');
  return { useExperienceMode: useStaticExperienceMode };
});

import WelcomeScreen from '@/app/welcome';
import { renderStaticScreen } from '@/test-support/screen-render';

const api = createMockApi();

/** State in declaration order: selected, saving, error. */
function render(selected: 'playing' | 'organizing' | null, saving = false, error: string | null = null) {
  return renderStaticScreen(WelcomeScreen, { api, pathname: '/welcome', state: [selected, saving, error] });
}

function tagFor(markup: string, label: RegExp): string {
  const match = markup.match(new RegExp(`<[^>]*aria-label="${label.source}[^"]*"[^>]*>`));
  if (!match) throw new Error(`no element labelled ${label}`);
  return match[0];
}

describe('the role choice', () => {
  it('asks the question with both answers and neither picked', () => {
    const markup = render(null);
    expect(markup).toContain(`How will you use ${APP_NAME}?`);
    expect(tagFor(markup, /I’ll play/)).toContain('aria-checked="false"');
    expect(tagFor(markup, /I’ll only organise/)).toContain('aria-checked="false"');
    expect(markup).toContain('YOUR NEXT MATCH');
    expect(markup).toContain('A LEAGUE YOU RUN');
  });

  it('keeps the button shut until a card is picked', () => {
    expect(tagFor(render(null), /Choose one to continue/)).toContain('aria-disabled="true"');
    expect(tagFor(render('organizing'), /Start organising/)).not.toContain('aria-disabled="true"');
    expect(tagFor(render('playing'), /Start playing/)).not.toContain('aria-disabled="true"');
  });

  it('marks only the picked card', () => {
    const markup = render('organizing');
    expect(tagFor(markup, /I’ll only organise/)).toContain('aria-checked="true"');
    expect(tagFor(markup, /I’ll play/)).toContain('aria-checked="false"');
  });

  it('holds both cards and the button while the answer saves', () => {
    const markup = render('organizing', true);
    expect(tagFor(markup, /Saving…/)).toContain('aria-disabled="true"');
    expect(tagFor(markup, /I’ll play/)).toContain('aria-disabled="true"');
  });

  it('shows where to change it later', () => {
    expect(render(null)).toContain('To change it later, go to Profile, then Account, then Mode.');
  });

  it('says when the answer did not save, and lets it be tried again', () => {
    const markup = render('playing', false, 'That didn’t save. Check your connection and try again.');
    expect(markup).toContain('That didn’t save.');
    expect(tagFor(markup, /Start playing/)).not.toContain('aria-disabled="true"');
  });
});
