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

/** The two thresholds the server publishes. Kept local to the client and the route: `contract.ts` is frozen, and two numbers do not need it. */
export type ClientBuildPolicy = {
  minimumBuild: number;
  recommendedBuild: number;
};

export type UpdateGate = 'blocked' | 'nudge' | 'none';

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
 * Android is built from the package name, which is already known. **iOS needs the numeric App
 * Store id, which is issued when the app record is created and is not in this repository yet** —
 * so until `APP_STORE_ID` is filled in, the blocking screen states what to do instead of offering
 * a button that opens nothing. A dead button on a screen somebody cannot leave is worse than no
 * button: there is no other way out of that screen by design.
 *
 * `itms-apps://` opens the App Store app directly rather than bouncing through a browser.
 */
export function storeUrl(
  os: 'ios' | 'android' | 'web' | string,
  appStoreId: string | null,
  bundleId: string,
): string | null {
  if (os === 'android') return `market://details?id=${bundleId}`;
  if (os === 'ios') return appStoreId === null ? null : `itms-apps://apps.apple.com/app/id${appStoreId}`;
  return null;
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
