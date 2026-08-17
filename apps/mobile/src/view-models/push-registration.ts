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
  /** The signed-in account, not a boolean — see `shouldRegister` for why identity is needed. */
  userId: string | null;
  permission: PushPermission;
}): PushRegistrationStep {
  if (!state.isDevice) return { action: 'skip', reason: 'not_a_device' };
  if (state.userId === null) return { action: 'skip', reason: 'signed_out' };
  if (state.permission === 'denied') return { action: 'skip', reason: 'denied' };
  if (state.permission === 'undetermined') return { action: 'ask' };
  return { action: 'register' };
}

/** What the last successful registration in this app session claimed. */
export type LastRegistration = { token: string; userId: string };

/**
 * Whether to send the token again.
 *
 * **Keyed by account, not by a boolean, and that is Codex New's blocker rather than a
 * refinement.** The first version remembered only *whether* it had registered this session.
 * So: A signs in and registers, signs out, B signs in **without restarting the app** — same
 * device, same token, flag still set — and the hook returned before calling the server.
 * The server's upsert is token-keyed and deliberately transfers ownership on re-registration,
 * so the row stayed with A: **A's reminders keep arriving on B's phone, and B gets none.**
 * Silent on both sides, and it survives until the app is force-quit.
 *
 * **Yes on every launch where nothing changed, which is deliberate rather than lazy.**
 * Registration is an idempotent upsert whose whole product is `lastSeenAt`, and the contract
 * says why: *"a device whose registration silently stopped refreshing is the failure mode
 * that makes push go quiet without any error anywhere."*
 *
 * A changed **token** is the reinstall and restore-to-new-device case; a changed **account**
 * is the shared-phone case. Both must reach the server immediately rather than at whatever
 * interval a refresh happens to run.
 */
export function shouldRegister(args: {
  token: string;
  userId: string;
  last: LastRegistration | null;
}): boolean {
  if (args.last === null) return true;
  if (args.last.token !== args.token) return true;
  return args.last.userId !== args.userId;
}

/**
 * The IO one registration pass needs, injected so the pass itself can be tested.
 *
 * **This exists because of Codex New's round-two blocker, and the blocker is worth stating.**
 * Round one keyed `shouldRegister` by account, which was correct and useless: the hook mounted
 * once, its effect depended only on a stable API object, and so it **never ran again**. The
 * predicate knew A → B needed a re-registration and nothing ever asked it. The test proved the
 * pure function; no caller invoked it for B.
 *
 * That is the third time in one day that extracting a rule, testing the extract and leaving the
 * caller unverified has produced a passing suite over a broken feature. So the orchestration —
 * the sequence of asks and the decision to write — moves here too, where a test can drive it
 * across transitions without a device.
 */
export type PushRegistrationDeps = {
  isDevice: () => boolean;
  /** Null when signed out, unreachable, or the session has expired. */
  getUserId: () => Promise<string | null>;
  getPermission: () => Promise<PushPermission>;
  requestPermission: () => Promise<PushPermission>;
  getDeviceToken: () => Promise<string | null>;
  register: (args: { token: string; userId: string }) => Promise<void>;
};

/**
 * One pass: decide, ask if needed, and register if the account or token has moved.
 *
 * Returns what the caller should remember. **Returning it rather than mutating** is what lets
 * a test run signed-out → A → B as three ordinary calls and assert what each one wrote.
 */
export type RegistrationTrigger = 'identity' | 'foreground';

export async function runPushRegistration(
  deps: PushRegistrationDeps,
  last: LastRegistration | null,
  trigger: RegistrationTrigger = 'identity',
): Promise<LastRegistration | null> {
  if (!deps.isDevice()) return last;

  // Resolved before the permission prompt, so a signed-out pass never spends the one system
  // dialog iOS gives this install.
  const userId = await deps.getUserId();
  const step = pushRegistrationStep({
    isDevice: true,
    userId,
    permission: await deps.getPermission(),
  });

  if (step.action === 'skip' || userId === null) return last;

  if (step.action === 'ask') {
    // Re-read rather than assumed: somebody can decline, and continuing would fetch a token
    // this app is not allowed to use.
    if ((await deps.requestPermission()) !== 'granted') return last;
  }

  const token = await deps.getDeviceToken();
  if (token === null || token === '') return last;
  /**
   * **A foreground pass always writes, and that is the point of having one.**
   *
   * Codex New's round-three blocker: the hook grew an AppState trigger with a comment saying
   * it refreshes `lastSeenAt` on a phone that is never force-quit — and then deduplicated it
   * away, because an ordinary background → active transition has the same account and the same
   * token, so `shouldRegister` returned false and nothing was written. A docblock claiming a
   * guarantee the code does not provide is how the next person deletes the real one.
   *
   * `identity` passes still dedupe: sign-in, sign-out and account switch fire on every render
   * of a changed session, and writing on each would be chatter. A foreground event is rare and
   * is exactly when the server most needs to hear that this device is alive.
   */
  if (trigger !== 'foreground' && !shouldRegister({ token, userId, last })) return last;

  await deps.register({ token, userId });
  return { token, userId };
}

/**
 * Serialises registration passes and coalesces the ones that overlap.
 *
 * **Codex New's other round-three blocker, and the sharper of the two.** The hook guarded
 * concurrency with a boolean: a pass already running meant a new trigger returned immediately.
 * So if A's pass was still awaiting permission, a token or the network when B signed in, B's
 * trigger was **dropped permanently** — nothing queued a rerun. B never registers, and
 * depending on cookie timing A's in-flight request can even be authenticated as B while `last`
 * records A.
 *
 * A dropped trigger is worse than a duplicated one here, so an overlapping trigger is
 * remembered and replayed after the current pass finishes rather than discarded. The loop
 * continues until nothing further is pending, which also collapses a burst of session renders
 * into one extra pass instead of a queue of them.
 *
 * **`foreground` wins when both are pending**, because it is the stronger instruction: it
 * writes unconditionally, so replaying it also satisfies whatever the identity pass would have
 * done.
 *
 * Lives here rather than in the hook so a test can hold A open and sign B in underneath it —
 * which is not something a React effect lets you express.
 */
export function createPushRegistrationRunner(deps: PushRegistrationDeps) {
  let last: LastRegistration | null = null;
  let running = false;
  let queued: RegistrationTrigger | null = null;

  async function trigger(reason: RegistrationTrigger): Promise<void> {
    if (running) {
      queued = queued === 'foreground' || reason === 'foreground' ? 'foreground' : reason;
      return;
    }
    running = true;
    try {
      let next: RegistrationTrigger | null = reason;
      while (next !== null) {
        last = await runPushRegistration(deps, last, next);
        next = queued;
        queued = null;
      }
    } finally {
      running = false;
    }
  }

  return { trigger, lastRegistration: () => last };
}
