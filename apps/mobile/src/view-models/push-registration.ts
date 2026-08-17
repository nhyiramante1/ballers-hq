/**
 * Whether this app should ask for notifications, and whether it should register a token —
 * CB-14's mobile half.
 *
 * **The decision lives here rather than in the hook** because the mobile test project has no
 * renderer (CN-15), and because the interesting part is *when not to*. The hook is the
 * plumbing; every rule a person could be annoyed by is below.
 *
 * ## The one that would break everything silently
 *
 * The server sends **directly to APNs** — `apns.ts` posts `args.deviceToken` to Apple with a
 * signed provider JWT. So the app must register the **native device token**
 * (`getDevicePushTokenAsync`), never an Expo push token. Registering an Expo token makes
 * Apple answer `BadDeviceToken`, and `apns.ts` retires the row on that response — so the
 * device goes quiet **permanently**, with a successful-looking registration and no error
 * anywhere. That is why it is stated here and not only in the hook.
 */

export type PushPermission = 'granted' | 'denied' | 'undetermined';

export type PushRegistrationStep =
  | { action: 'skip'; reason: 'not_a_device' | 'signed_out' | 'denied' }
  | { action: 'ask' }
  | { action: 'register' };

/**
 * What to do next, given what we know right now.
 *
 * **`denied` is a stop, not a retry.** iOS shows the system dialog once per install; asking
 * again returns `denied` without showing anything, so a re-prompt is a loop that looks like a
 * bug from the inside and does nothing from the outside. Changing the answer means going to
 * Settings, which is a different conversation and a different screen.
 *
 * **Signed out is a stop because the token has nowhere to go.** `push_tokens.user_id` is
 * `NOT NULL` — a token is meaningless without an account to attach it to, so asking before
 * sign-in spends the one permission prompt this install gets on a request we cannot honour.
 *
 * **Not a physical device is a stop because the simulator cannot produce an APNs token at
 * all.** `getDevicePushTokenAsync` rejects there, and a developer would read that rejection
 * as push being broken rather than as the simulator being a simulator.
 */
export function pushRegistrationStep(state: {
  isDevice: boolean;
  isSignedIn: boolean;
  permission: PushPermission;
}): PushRegistrationStep {
  if (!state.isDevice) return { action: 'skip', reason: 'not_a_device' };
  if (!state.isSignedIn) return { action: 'skip', reason: 'signed_out' };
  if (state.permission === 'denied') return { action: 'skip', reason: 'denied' };
  if (state.permission === 'undetermined') return { action: 'ask' };
  return { action: 'register' };
}

/**
 * Whether to send the token again, given what was last sent.
 *
 * **Yes on every launch where nothing changed, and that is deliberate rather than lazy.**
 * Registration is an idempotent upsert whose whole product is `lastSeenAt`, and the contract
 * says why: *"a device whose registration silently stopped refreshing is the failure mode
 * that makes push go quiet without any error anywhere."* A client that registers once and
 * never again removes the server's only way to tell a live device from a dead one.
 *
 * The parameter exists for the case that is **not** a refresh: a token that changed, which
 * happens on reinstall and on restore-to-new-device. Those must reach the server promptly
 * rather than at whatever interval a refresh happens to run.
 */
export function shouldRegister(args: {
  token: string;
  lastRegisteredToken: string | null;
  registeredThisSession: boolean;
}): boolean {
  if (args.token !== args.lastRegisteredToken) return true;
  return !args.registeredThisSession;
}
