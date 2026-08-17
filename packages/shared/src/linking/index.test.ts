import { describe, expect, it } from 'vitest';

import { SHARE_PATH_PREFIX, pathPrefixMatches } from './index';

/**
 * CV-43, BLOCKER 2 from Codex New's review.
 *
 * The bug this pins: `pathPrefix: "/m"` reads as "the share route" and is actually "any path
 * beginning with the letter m". `/matches/{id}` is the web dashboard's authenticated match
 * route, it has no mobile screen, and an `autoVerify` filter claiming it would have taken
 * those links off the browser to show nothing.
 *
 * Asserted over real paths rather than over the literal, because a test that reads
 * `expect(SHARE_PATH_PREFIX).toBe('/m/')` restates the value instead of checking the rule —
 * and would have passed just as happily on the broken one.
 */
describe('share link path prefix', () => {
  it('claims a shared match poster', () => {
    expect(pathPrefixMatches(SHARE_PATH_PREFIX, '/m/friday-kickabout')).toBe(true);
  });

  it('does not claim the dashboard namespace, which has no mobile screen', () => {
    expect(pathPrefixMatches(SHARE_PATH_PREFIX, '/matches/abc123')).toBe(false);
  });

  it('is the bug the trailing slash fixes, stated as its own case', () => {
    // The rejected prefix, kept as evidence rather than described in prose: without the
    // slash the dashboard route matches, which is what shipped for review.
    expect(pathPrefixMatches('/m', '/matches/abc123')).toBe(true);
    expect(pathPrefixMatches(SHARE_PATH_PREFIX, '/matches/abc123')).toBe(false);
  });

  it('leaves every other route on this origin to the browser', () => {
    // `/sign-in` is the one that matters: its OAuth round trip has to finish in a browser,
    // and an app that intercepts its own redirect cannot complete it.
    for (const path of ['/sign-in', '/create', '/', '/api/me', '/matches']) {
      expect(pathPrefixMatches(SHARE_PATH_PREFIX, path)).toBe(false);
    }
  });
});
