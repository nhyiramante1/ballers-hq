import { createMockApi, createReviewFixtureState, type MatchApi } from '@campus-ball/shared/mock';
import { SITE_URL } from '@campus-ball/shared/config';
import { createContext, type PropsWithChildren, useRef } from 'react';
import { Platform } from 'react-native';

import { clientBuildHeaders } from '@/lib/client-build';
import { createHttpMatchApi } from '@/lib/http-match-api';
import { getAuthCookie } from '@/providers/auth-session-provider';
import { type ExperienceMode, useExperienceMode } from '@/providers/experience-mode-provider';

export const MatchApiContext = createContext<MatchApi | null>(null);

export function configuredApi(
  experienceMode: ExperienceMode = 'real',
  onUnauthorized?: () => void,
): MatchApi {
  const mode = process.env.EXPO_PUBLIC_MATCH_API;
  // Guest mode is a hard data boundary, not merely a visual label. Even a production build
  // configured for the live API receives a fresh in-memory world here.
  if (experienceMode === 'guest') {
    return createMockApi(createReviewFixtureState(new Date()));
  }
  // Development remains demoable offline. Set EXPO_PUBLIC_MATCH_API=real to exercise
  // the server locally; production builds use HTTP unless explicitly set to mock.
  // Anchored to the real clock, not to the fixtures' historic default. CB-29: the demo
  // world used to be pinned to 2026-08-15, so once that afternoon passed mock mode showed a
  // "next match" that had already kicked off — on the screen whose only job is answering
  // whether there is a ball on. Tests still call `createFixtureState()` bare and get the
  // fixed anchor, so this moves the app without moving their determinism.
  if (mode === 'mock' || (__DEV__ && mode !== 'real')) {
    return createMockApi(createReviewFixtureState(new Date()));
  }

  // SITE_URL is the deployed API origin, so real mode works in a native build without
  // copying a production value into local Expo configuration. Preview and local servers
  // can still override it explicitly.
  const baseUrl = process.env.EXPO_PUBLIC_API_URL ?? SITE_URL;
  const buildHeaders = clientBuildHeaders(undefined, Platform.OS);
  return createHttpMatchApi({
    baseUrl,
    // CV-181. **Absent rather than empty where there is no binary to name** — same reasoning as
    // `getCookie` above, where "the option is missing" is itself the signal and an empty stand-in
    // would be indistinguishable from a real read that came back with nothing.
    ...(Object.keys(buildHeaders).length > 0 ? { clientBuildHeaders: buildHeaders } : {}),
    // **Native only, and its absence is load-bearing.** `getAuthCookie` already returns null on
    // web, so passing it there was harmless but indistinguishable from a native read that failed
    // — and `http-match-api`'s 401 rule needs to tell those two apart to avoid signing somebody
    // out over a request that never carried a credential. Wired here, "getCookie exists" means
    // "this platform must attach the cookie itself".
    ...(Platform.OS === 'web' ? {} : { getCookie: getAuthCookie }),
    ...(onUnauthorized ? { onUnauthorized } : {}),
  });
}

/**
 * **One `me()` in flight at a time — #279 fix 3.**
 *
 * Twenty call sites ask for the profile, and on a single Home load about five of them ask at once:
 * `use-matches`, the onboarding redirect, the tour redirect, the pending-invitation notice, and
 * the Squad tab when it mounts. Measured against production it was among the slowest endpoints
 * per call, so it was the worst one in the app to be requesting five times in the same second.
 *
 * **Deduplicates in flight and caches nothing.** A second caller that arrives while a request is
 * open shares that promise; a caller that arrives after it settles makes a fresh request. That is
 * deliberately weaker than a TTL cache: it removes the duplication the measurement actually found
 * — concurrent, same-instant calls — without introducing any window in which an edited profile
 * could read back stale. A cache would be faster again and would need an invalidation story that
 * every one of those twenty call sites would have to be audited against.
 *
 * **Wrapped here rather than at the call sites** so all twenty benefit without being touched, and
 * so the mock gets it too — the demo pays the same duplication.
 */
function shareInFlightProfile(api: MatchApi): MatchApi {
  let pending: ReturnType<MatchApi['me']> | null = null;
  return Object.assign(Object.create(Object.getPrototypeOf(api) as object) as MatchApi, api, {
    me() {
      if (pending) return pending;
      pending = api.me().finally(() => { pending = null; });
      return pending;
    },
  });
}

export function MatchApiProvider({ children }: PropsWithChildren) {
  const { mode, sessionExpired } = useExperienceMode();
  const apiRef = useRef<MatchApi | null>(null);
  // While the entry choice is visible, keep the navigator on mock data underneath it. That
  // preserves Expo Router's always-mounted root without letting a pre-choice screen make a
  // live request. Choosing either mode remounts this provider with the intended client.
  apiRef.current ??= shareInFlightProfile(configuredApi(mode ?? 'guest', sessionExpired));

  return <MatchApiContext.Provider value={apiRef.current}>{children}</MatchApiContext.Provider>;
}
