import { ApiClientError } from '@campus-ball/shared/mock';
import { describe, expect, it } from 'vitest';

import { isMissingFailure, isSignedOutFailure, loadFailureMessage } from './load-failure';

describe('isSignedOutFailure', () => {
  it('recognises the one failure whose only cure is signing in', () => {
    expect(isSignedOutFailure(new ApiClientError('unauthorized', 'Sign in required'))).toBe(true);
  });

  /**
   * The regression this file exists for.
   *
   * Both match hooks used to rewrite any non-contract error as
   * `new ApiClientError('not_found', …)`. A signed-out session that surfaced as anything
   * other than a clean 401 therefore arrived claiming to be a missing match, and the
   * signed-out branch could not fire — which is what the owner saw after signing out:
   * a "Try again" button that could never succeed.
   */
  it.each([
    new ApiClientError('not_found', 'Could not load matches'),
    new TypeError('Network request failed'),
    new Error('boom'),
    'a string',
    null,
    undefined,
  ])('does not mistake %s for being signed out', (cause) => {
    expect(isSignedOutFailure(cause)).toBe(false);
  });
});

describe('loadFailureMessage', () => {
  it('uses a contract error as written, because it is already meant for a person', () => {
    expect(loadFailureMessage(new ApiClientError('match_full', 'This match is full'), 'Fallback'))
      .toBe('This match is full');
  });

  /**
   * The behaviour that makes the next mystery diagnosable rather than silent.
   *
   * Home rendered no message at all for a failed load — a bare orange button — and Profile
   * rendered only its own fallback sentence. Neither carried what actually went wrong, so
   * the only way to learn anything was to reason about it from outside.
   */
  it('keeps the screen wording and appends the real cause', () => {
    expect(loadFailureMessage(new TypeError('Network request failed'), 'Could not load matches'))
      .toBe('Could not load matches (Network request failed)');
  });

  it.each([
    ['an empty message', new Error('   ')],
    ['a non-Error throw', 'something odd'],
    ['nothing at all', undefined],
  ])('falls back cleanly for %s rather than showing an empty parenthesis', (_label, cause) => {
    expect(loadFailureMessage(cause, 'Could not load matches')).toBe('Could not load matches');
  });
});

describe("isMissingFailure", () => {
  it("recognises the server's not_found", () => {
    expect(isMissingFailure(new ApiClientError("not_found", "Match not found"))).toBe(true);
  });

  /**
   * The negative control that makes the positive one mean something: `unauthorized` is the
   * code CB-32's caller must treat differently, since a shared link followed while signed
   * out is an ordinary path rather than a dead link.
   */
  it("does not treat a signed-out failure as missing", () => {
    expect(isMissingFailure(new ApiClientError("unauthorized", "Sign in required"))).toBe(false);
  });

  it("does not treat an ordinary error as missing", () => {
    expect(isMissingFailure(new Error("Network request failed"))).toBe(false);
  });
});
