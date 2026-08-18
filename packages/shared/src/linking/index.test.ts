import { describe, expect, it } from 'vitest';

import { SITE_URL } from '../config';
import { SHARE_PATH_PREFIX, pathPrefixMatches, publicMatchUrl } from './index';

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

describe('publicMatchUrl', () => {
  it('builds the canonical link, interpolated from SITE_URL rather than a second literal', () => {
    // What is worth asserting is the path this function builds, not the origin it was
    // handed — a literal origin here is the second copy CV-49 already named once.
    expect(publicMatchUrl('friday-fill')).toBe(`${SITE_URL}/m/friday-fill`);
  });

  it('is claimed by SHARE_PATH_PREFIX, since that is the whole reason the two must agree', () => {
    // Stripped by string rather than parsed via `new URL()` — this package types against
    // `lib: ["ES2022"]` only, and the origin is known here rather than something to
    // recover from the built string.
    const path = publicMatchUrl('friday-fill').slice(SITE_URL.length);
    expect(pathPrefixMatches(SHARE_PATH_PREFIX, path)).toBe(true);
  });

  it('produces an absolute https link, since it is pasted into other apps', () => {
    // A relative path would satisfy the assertion above if the base were dropped, and a
    // relative link in a group chat is simply broken.
    expect(publicMatchUrl('friday-fill').startsWith('https://')).toBe(true);
  });
});
