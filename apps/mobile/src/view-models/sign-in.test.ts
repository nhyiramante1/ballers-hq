import { describe, expect, it, vi } from 'vitest';

import { ApiClientError } from '@campus-ball/shared/mock';

import {
  isSignedOut,
  sharedLinkSignInHref,
  signInLanding,
  socialButtonDimmed,
  socialSignInStatus,
  startSocialSignIn,
  webSignInCallbackURL,
} from './sign-in';

describe('web sign-in return paths', () => {
  it('keeps shared match and squad paths inside the hosted app', () => {
    expect(webSignInCallbackURL('/app/m/friday?from=chat#teams', '/app')).toBe(
      '/app/m/friday?from=chat#teams',
    );
    expect(webSignInCallbackURL('/app/s/mandem-fc', '/app')).toBe('/app/s/mandem-fc');
  });

  it('refuses every path that could leave /app', () => {
    for (const returnTo of [
      'https://evil.example/app/m/friday',
      '//evil.example/app/m/friday',
      '/m/friday',
      '/app/../outside',
      '/app/%2e%2e/outside',
      '/app\\m\\friday',
      '/app/sign-in',
    ]) {
      expect(webSignInCallbackURL(returnTo, '/app')).toBe('/app');
    }
  });

  it('does not trust a misconfigured fallback root', () => {
    expect(webSignInCallbackURL(undefined, 'https://evil.example/app')).toBe('/app');
    expect(webSignInCallbackURL(undefined, '//evil.example/app')).toBe('/app');
    expect(webSignInCallbackURL(undefined, '/app/other')).toBe('/app');
    expect(webSignInCallbackURL(undefined, '/app?from=somewhere')).toBe('/app');
  });

  it('carries a link in the web sign-in URL and leaves native navigation unchanged', () => {
    expect(sharedLinkSignInHref('/m/friday-kickabout', 'web', '/app')).toBe(
      '/sign-in?returnTo=%2Fapp%2Fm%2Ffriday-kickabout',
    );
    expect(sharedLinkSignInHref('/s/mandem-fc', 'web', '/app')).toBe(
      '/sign-in?returnTo=%2Fapp%2Fs%2Fmandem-fc',
    );
    expect(sharedLinkSignInHref('/m/friday-kickabout', 'ios', '/app')).toBe('/sign-in');
    expect(sharedLinkSignInHref('/s/mandem-fc', 'android', '/app')).toBe('/sign-in');
  });
});

describe('web sign-in leaves the page', () => {
  /** Owner, 2026-10-10: a yellow "Sign-in did not complete" flashed before the web page went to Google. */
  it('does not ask for a session while the browser is leaving for the provider', async () => {
    const getSession = vi.fn(async () => ({ data: null }));
    const outcome = await startSocialSignIn('google', async () => ({ data: { url: 'https://accounts.google.com/x', redirect: true } } as never), getSession, '/app', true);
    expect(outcome).toEqual({ ok: false, message: null, leaving: true });
    expect(getSession).not.toHaveBeenCalled();
  });

  it('still reports a provider error on the web', async () => {
    const outcome = await startSocialSignIn('google', async () => ({ error: { message: 'Provider is not configured' } }), vi.fn(), '/app', true);
    expect(outcome).toEqual({ ok: false, message: 'Provider is not configured' });
  });

  it('keeps confirming the session natively', async () => {
    const getSession = vi.fn(async () => ({ data: null }));
    const outcome = await startSocialSignIn('google', async () => ({}), getSession);
    expect(getSession).toHaveBeenCalledTimes(1);
    expect(outcome).toEqual({ ok: false, message: 'Sign-in did not complete. Try again.' });
  });
});

describe('signInLanding', () => {
  it('returns you to whatever sent you here', () => {
    // The profile or squad tab bounced you; going back is what you were trying to do.
    expect(signInLanding(true)).toEqual({ action: 'back' });
  });

  it('goes home on a cold start, where there is nothing behind this screen', () => {
    // CV-15 was shipped with no success path at all, so the app sat on the sign-in screen
    // after a successful sign-in. A bare `back()` here would be the same bug in a new
    // costume: nothing to return to, so nothing visibly happens.
    expect(signInLanding(false)).toEqual({ action: 'replace', href: '/' });
  });
});

describe('isSignedOut', () => {
  it('is true only for the failure that a retry cannot fix', () => {
    expect(isSignedOut(new ApiClientError('unauthorized', 'Sign in required'))).toBe(true);

    // Everything else keeps its retry: a blip or a server error genuinely can succeed on
    // a second attempt, and only this one has a different answer to offer instead.
    expect(isSignedOut(new ApiClientError('not_found', 'Could not reach the match server'))).toBe(false);
    expect(isSignedOut(new ApiClientError('match_full', 'This match is full'))).toBe(false);
    expect(isSignedOut(new Error('network down'))).toBe(false);
    expect(isSignedOut(undefined)).toBe(false);
  });
});

describe('sign-in view model', () => {
  const withSession = () => Promise.resolve({ data: { user: { id: 'user-1' } } });
  const withoutSession = () => Promise.resolve({ data: null });

  it('passes the provider through rather than hardcoding one', async () => {
    const social = vi.fn(async () => ({ error: null }));

    // Apple is a review requirement, not a product choice — the App Store rejects an app
    // offering third-party sign-in without it. This guards the generalisation: the
    // function was named for Google and passed `provider: 'google'` internally, so a
    // second provider would have meant a near-copy differing by a string.
    await startSocialSignIn('apple', social, withSession);
    expect(social).toHaveBeenCalledWith({ provider: 'apple', callbackURL: '/' });

    await startSocialSignIn('google', social, withSession);
    expect(social).toHaveBeenLastCalledWith({ provider: 'google', callbackURL: '/' });
  });

  it('only succeeds once a session actually exists', async () => {
    const social = vi.fn(async () => ({ error: null }));

    // The defect this replaces: `{ error: null }` was treated as authenticated, so the
    // app navigated away having signed nobody in. The Expo plugin returns no error after
    // a dismissed browser, and writes its cookie only from a response that carries one —
    // so "no error" covers at least two signed-out states.
    expect(await startSocialSignIn('google', social, withoutSession)).toEqual({
      ok: false,
      message: 'Sign-in did not complete. Try again.',
    });
  });

  it('does not disguise a session verification failure as browser cancellation', async () => {
    const social = vi.fn(async () => ({ error: null }));
    const getSession = vi.fn(async () => { throw new Error('network down'); });

    expect(await startSocialSignIn('google', social, getSession)).toEqual({
      ok: false,
      message: 'Could not confirm sign-in. Check your connection and try again.',
    });
  });

  it('starts a real sign-in with the provider the button names', async () => {
    const social = vi.fn(async () => ({ error: null }));

    const outcome = await startSocialSignIn('google', social, withSession);

    // CV-13's hard requirement is that nothing here is simulated. This asserts the call
    // actually reaches the client, with the provider the screen claims — a screen that
    // appears to sign you in and does not is the dead-control failure this codebase has
    // now rejected four times.
    expect(social).toHaveBeenCalledTimes(1);
    expect(social).toHaveBeenCalledWith({ provider: 'google', callbackURL: '/' });
    expect(outcome).toEqual({ ok: true });
  });

  it('surfaces a real provider error in words', async () => {
    const social = vi.fn(async () => ({ error: { message: 'Google is unavailable' } }));

    expect(await startSocialSignIn('google', social, withSession)).toEqual({
      ok: false,
      message: 'Google is unavailable',
    });
  });

  it('falls back to its own copy when the provider gives no message', async () => {
    const social = vi.fn(async () => ({ error: {} }));
    const outcome = await startSocialSignIn('google', social, withSession);

    // An empty error rendered as an empty warning line looks like a rendering bug rather
    // than a failure, so there is always something to read.
    expect(outcome.ok).toBe(false);
    expect(outcome.ok === false && outcome.message).toBeTruthy();
  });

  it('says nothing when the person simply closed the browser', async () => {
    const social = vi.fn(async () => {
      throw new Error('dismissed');
    });

    // The common unsuccessful path on native, because the OAuth browser opens over a
    // still-mounted app. Cancelling is a normal act; a red alert for it would be the
    // screen's own small dishonesty. `null` means failed-but-silent, not success.
    expect(await startSocialSignIn('google', social, withSession)).toEqual({ ok: false, message: null });
  });
});

/**
 * Owner 2026-09-26: pressing Apple made Google look pressed. `disabled` and a press share one dim in
 * `ActionButton`, and Apple's native button shows neither, so blocking Google meant dimming it.
 */
describe('socialButtonDimmed', () => {
  it('does not dim Google while Apple is in flight', () => {
    expect(socialButtonDimmed('google', 'apple')).toBe(false);
  });

  it('dims Google while Google itself is in flight', () => {
    expect(socialButtonDimmed('google', 'google')).toBe(true);
  });

  it('dims nothing when nothing is in flight', () => {
    expect(socialButtonDimmed('google', null)).toBe(false);
    expect(socialButtonDimmed('apple', null)).toBe(false);
  });
});

describe('socialSignInStatus', () => {
  it('says Apple is working, because Apple\'s own button cannot', () => {
    expect(socialSignInStatus('apple')).toBe('Continuing with Apple…');
  });

  it('says nothing for Google, whose label already says Opening…, or when idle', () => {
    expect(socialSignInStatus('google')).toBeNull();
    expect(socialSignInStatus(null)).toBeNull();
  });
});
