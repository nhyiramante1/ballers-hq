import { pathPrefixMatches } from '@campus-ball/shared/linking';
import { describe, expect, it } from 'vitest';

import appConfig from '../../app.config';

/**
 * CV-43. **Tests the caller, not the extract** — the gap Codex New found on re-review.
 *
 * `packages/shared/src/linking/index.test.ts` proves `pathPrefixMatches` behaves, and proves
 * nothing about whether `app.config.ts` uses it. Mutating the config back to the rejected
 * `pathPrefix: "/m"` left all eight of those tests green — and that literal is exactly what
 * shipped for review the first time, so this is not a hypothetical.
 *
 * The board's name for this is *extract the rule, test the extract, leave the caller
 * unverified*. It is the same shape as CV-33 and CV-34, one level down: there a client copy
 * drifted from a server rule; here the config could drift from the rule it is supposed to be
 * built from, and every test that mentions the rule keeps passing.
 *
 * So this evaluates the real exported config and applies the assertions to **the value it
 * actually emits**.
 */
const config = appConfig({ config: {} } as never);

function emittedAndroidPathPrefix(): string {
  const filter = config.android?.intentFilters?.[0];
  const data = Array.isArray(filter?.data) ? filter?.data[0] : filter?.data;
  const prefix = data?.pathPrefix;
  // Asserted rather than defaulted: a missing filter must fail loudly here, not silently
  // pass every case below by comparing against undefined.
  if (typeof prefix !== 'string') {
    throw new Error('app.config.ts emits no Android pathPrefix for the share route');
  }
  return prefix;
}

describe('app.config.ts — the Android share filter it actually emits', () => {
  it('claims a shared match poster', () => {
    expect(pathPrefixMatches(emittedAndroidPathPrefix(), '/m/friday-kickabout')).toBe(true);
  });

  it('does not claim the dashboard namespace, which has no mobile screen', () => {
    // The mutation this test exists for: revert the config to "/m" and this goes red,
    // because "/m" is a literal prefix of "/matches".
    expect(pathPrefixMatches(emittedAndroidPathPrefix(), '/matches/abc123')).toBe(false);
  });

  it('leaves sign-in and the rest of the origin to the browser', () => {
    for (const path of ['/sign-in', '/create', '/']) {
      expect(pathPrefixMatches(emittedAndroidPathPrefix(), path)).toBe(false);
    }
  });

  it('associates the iOS entitlement with the same host the links are shared on', () => {
    // The iOS half has the same caller-drift risk and none of the path-prefix subtlety:
    // a mismatched applinks entry fails silently, with iOS simply opening Safari.
    expect(config.ios?.associatedDomains).toEqual(['applinks:ball.nhyiramante.com']);
  });
});

describe('app.config.ts — production check-in permissions', () => {
  it('explains foreground precise location to iOS', () => {
    expect(config.ios?.infoPlist?.NSLocationWhenInUseUsageDescription).toContain(
      'only when you check in',
    );
  });

  it('emits both Android foreground location permissions', () => {
    expect(config.android?.permissions).toEqual(expect.arrayContaining([
      'android.permission.ACCESS_COARSE_LOCATION',
      'android.permission.ACCESS_FINE_LOCATION',
    ]));
  });

  it('runs the Expo Location config plugin with the same user-facing purpose', () => {
    const locationPlugin = config.plugins?.find(
      (plugin) => Array.isArray(plugin) && plugin[0] === 'expo-location',
    );
    expect(locationPlugin).toEqual([
      'expo-location',
      expect.objectContaining({ locationWhenInUsePermission: expect.stringContaining('only when you check in') }),
    ]);
  });
});
