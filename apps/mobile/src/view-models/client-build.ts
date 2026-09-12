/**
 * **What an out-of-date build is told, and when — CV-181.**
 *
 * Build 18 cannot show any of this, which is the whole reason the item exists: a shipped binary
 * cannot be taught to check its own age afterwards. Build 19 is the first one that can, so the
 * decision has to be right in the binary that introduces it.
 *
 * Every rule here fails **open**. A gate that defaults to on locks real people out of a working
 * app over a number the server did not manage to send, and the person holding the phone has no way
 * to argue with it.
 */

/** The small launch policy stays local to its one client and route; `contract.ts` remains frozen. */
export type ClientBuildPolicy = {
  minimumBuild: number;
  recommendedBuild: number;
  appStoreUrl: string | null;
};

export type UpdateGate = 'blocked' | 'nudge' | 'none';

/** Treat an invalid server payload exactly like a failed request: no new policy answer. */
export function parseClientBuildPolicy(value: unknown): ClientBuildPolicy | null {
  if (typeof value !== 'object' || value === null) return null;
  const candidate = value as Partial<ClientBuildPolicy>;
  if (!Number.isSafeInteger(candidate.minimumBuild) || (candidate.minimumBuild ?? -1) < 0) {
    return null;
  }
  if (!Number.isSafeInteger(candidate.recommendedBuild) || (candidate.recommendedBuild ?? -1) < 0) {
    return null;
  }
  if (candidate.appStoreUrl !== null && typeof candidate.appStoreUrl !== 'string') return null;
  if (typeof candidate.appStoreUrl === 'string') {
    try {
      if (new URL(candidate.appStoreUrl).protocol !== 'https:') return null;
    } catch {
      return null;
    }
  }
  return {
    minimumBuild: candidate.minimumBuild as number,
    recommendedBuild: candidate.recommendedBuild as number,
    appStoreUrl: candidate.appStoreUrl,
  };
}

/**
 * **`Application.nativeBuildVersion` is the binary's own `CFBundleVersion` / `versionCode`**, which
 * is the only source that cannot drift. `eas.json` sets `appVersionSource: "remote"` with
 * `autoIncrement`, so the number lives in EAS and **anything read from `app.json` would be stale
 * while looking perfectly correct** — the silent failure this item was written around.
 *
 * It is `string | null`, and **null on web**, where there is no binary to ask. Anything that is not
 * a plain non-negative integer is treated as no answer rather than coerced: `Number('')` is 0, and
 * a build of 0 compares as older than every threshold, which would blanket-block the web app.
 */
export function parseClientBuild(nativeBuildVersion: string | null | undefined): number | null {
  if (nativeBuildVersion === null || nativeBuildVersion === undefined) return null;
  const trimmed = nativeBuildVersion.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

/**
 * The decision itself: given this build, the published thresholds and whether the nudge has already
 * been waved away during this open, what does the app show?
 *
 * `policy === null` is "we did not get an answer" — at launch, or because the fetch failed — and it
 * shows nothing at all. **Below minimum outranks a dismissal**, because the blocking screen is not
 * something a person is allowed to wave away; only the nudge is.
 */
export function updateGate(
  build: number | null,
  policy: ClientBuildPolicy | null,
  nudgeDismissedThisOpen: boolean,
): UpdateGate {
  if (build === null || policy === null) return 'none';
  if (build < policy.minimumBuild) return 'blocked';
  if (build < policy.recommendedBuild) return nudgeDismissedThisOpen ? 'none' : 'nudge';
  return 'none';
}

/**
 * **Where "Update" sends somebody, and `null` when there is nowhere to send them.**
 *
 * Android is built from the package name, which is already known. iOS receives the whole HTTPS
 * destination with the thresholds, so App Store and TestFlight destinations can change without
 * freezing another value into the obsolete binary that needs the link. A malformed destination
 * becomes no button: a dead button on a screen somebody cannot leave is worse than no button.
 */
export function storeUrl(
  os: 'ios' | 'android' | 'web' | string,
  appStoreUrl: string | null,
  bundleId: string,
): string | null {
  if (os === 'android') return `market://details?id=${bundleId}`;
  if (os !== 'ios' || appStoreUrl === null) return null;
  try {
    return new URL(appStoreUrl).protocol === 'https:' ? appStoreUrl : null;
  } catch {
    return null;
  }
}

/**
 * **An "open" is a launch or a return to the foreground** — the owner's words, and the reason the
 * dismissal below is deliberately not persisted. Waving the nudge away silences it for this open
 * and it returns on the next one; storing it would make "remind me later" mean "never", which is
 * the opposite of the recurring nudge that was asked for.
 */
export type UpdateGateState = {
  policy: ClientBuildPolicy | null;
  nudgeDismissedThisOpen: boolean;
};

export type UpdateGateEvent =
  | { type: 'opened' }
  | { type: 'policy-answered'; policy: ClientBuildPolicy | null }
  | { type: 'nudge-dismissed' };

export type UpdateGateEffect = { type: 'fetch-policy' };

export type UpdateGateStep = { state: UpdateGateState; effects: UpdateGateEffect[] };

export const initialUpdateGateState: UpdateGateState = {
  policy: null,
  nudgeDismissedThisOpen: false,
};

export function updateGateReducer(
  state: UpdateGateState,
  event: UpdateGateEvent,
): UpdateGateStep {
  switch (event.type) {
    case 'opened':
      return {
        state: { ...state, nudgeDismissedThisOpen: false },
        effects: [{ type: 'fetch-policy' }],
      };

    /**
     * **A failed fetch leaves the last answer standing rather than replacing it with nothing.**
     * Clearing it would let somebody who is genuinely below the minimum walk past the blocking
     * screen by going offline. It cannot cause a lockout either: with no successful fetch yet the
     * policy is still null, and null shows nothing.
     */
    case 'policy-answered':
      return {
        state: event.policy === null ? state : { ...state, policy: event.policy },
        effects: [],
      };

    case 'nudge-dismissed':
      return { state: { ...state, nudgeDismissedThisOpen: true }, effects: [] };
  }
}
