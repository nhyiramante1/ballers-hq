import { describe, expect, it } from 'vitest';

import {
  createPushRegistrationRunner,
  pushRegistrationStep,
  runPushRegistration,
  shouldRegister,
  type PushPermission,
  type PushRegistrationDeps,
} from './push-registration';

const state = (overrides: Partial<Parameters<typeof pushRegistrationStep>[0]> = {}) => ({
  isDevice: true,
  userId: 'user-a',
  permission: 'granted' as PushPermission,
  ...overrides,
});

/**
 * CB-14's mobile half. Every test here is a case of *not* asking, because the failure modes
 * of push registration are all about spending a prompt or a token badly — none of them
 * announce themselves at runtime.
 */
describe('pushRegistrationStep', () => {
  it('registers when there is a device, an account and permission', () => {
    expect(pushRegistrationStep(state())).toEqual({ action: 'register' });
  });

  it('asks once when permission has never been decided', () => {
    expect(pushRegistrationStep(state({ permission: 'undetermined' }))).toEqual({ action: 'ask' });
  });

  it('never re-asks after a denial', () => {
    // iOS shows the system dialog once per install. Asking again returns denied without
    // showing anything, so a retry is a loop that does nothing and looks like a bug.
    expect(pushRegistrationStep(state({ permission: 'denied' })))
      .toEqual({ action: 'skip', reason: 'denied' });
  });

  it('does not spend the prompt before there is an account to attach a token to', () => {
    // push_tokens.user_id is NOT NULL: a token with no account cannot be stored, so asking
    // first spends the one prompt this install gets on a request we cannot honour.
    expect(pushRegistrationStep(state({ userId: null, permission: 'undetermined' })))
      .toEqual({ action: 'skip', reason: 'signed_out' });
  });

  it('stops on a simulator before anything can look broken', () => {
    // getDevicePushTokenAsync rejects on a simulator. Without this the rejection reads as
    // push being broken rather than as the simulator being a simulator.
    expect(pushRegistrationStep(state({ isDevice: false })))
      .toEqual({ action: 'skip', reason: 'not_a_device' });
  });

  it('checks the device before the account, so a simulator never reports as a session problem', () => {
    const result = pushRegistrationStep(state({ isDevice: false, userId: null }));
    expect(result).toEqual({ action: 'skip', reason: 'not_a_device' });
  });
});

describe('shouldRegister', () => {
  it('sends the first registration of a session, because lastSeenAt is the point', () => {
    // The contract: "a device whose registration silently stopped refreshing is the failure
    // mode that makes push go quiet without any error anywhere." Registering once and never
    // again removes the server's only way to tell a live device from a dead one.
    expect(shouldRegister({ token: 'abc', userId: 'a', last: null })).toBe(true);
  });

  it('does not re-send the same token for the same account within one session', () => {
    expect(shouldRegister({
      token: 'abc', userId: 'a', last: { token: 'abc', userId: 'a' },
    })).toBe(false);
  });

  it('sends a changed token immediately', () => {
    // Reinstall and restore-to-new-device both change the token. Waiting for the next
    // session means push silently goes to a dead token until then.
    expect(shouldRegister({
      token: 'new', userId: 'a', last: { token: 'old', userId: 'a' },
    })).toBe(true);
  });

  it('RE-REGISTERS THE SAME TOKEN FOR A DIFFERENT ACCOUNT', () => {
    /**
     * Codex New's blocker, and the reason this function takes an account rather than a
     * boolean. A signs in and registers, signs out, B signs in without restarting the app:
     * same device, same token. A boolean guard skips the call, the server's token-keyed row
     * stays owned by A, and **A's reminders arrive on B's phone while B gets none** — silent
     * on both sides, and it survives until the app is force-quit.
     */
    expect(shouldRegister({
      token: 'abc', userId: 'b', last: { token: 'abc', userId: 'a' },
    })).toBe(true);
  });
});

/**
 * CB-14 round two. The orchestration test Codex New asked for.
 *
 * The blocker it pins: keying `shouldRegister` by account was correct and inert, because the
 * hook's effect ran once at mount and never observed the transition. The predicate knew A → B
 * needed a re-registration; nothing asked it. These tests drive the pass across transitions,
 * which is the thing that was never exercised.
 */
describe('runPushRegistration across identity transitions', () => {
  function harness(overrides: Partial<PushRegistrationDeps> = {}) {
    const registered: { token: string; userId: string }[] = [];
    let userId: string | null = null;
    const deps: PushRegistrationDeps = {
      isDevice: () => true,
      getUserId: async () => userId,
      getPermission: async () => 'granted',
      requestPermission: async () => 'granted',
      // The same device token throughout — that is the whole point. A changed token would
      // make re-registration trivially correct and prove nothing about the account.
      getDeviceToken: async () => 'device-token-1',
      register: async (args) => { registered.push(args); },
      ...overrides,
    };
    return { deps, registered, signIn: (id: string | null) => { userId = id; } };
  }

  it('registers for A, then again for B on the same device and token', async () => {
    const { deps, registered, signIn } = harness();
    let last = null as Awaited<ReturnType<typeof runPushRegistration>>;

    // Launched signed out: nothing registered, and no prompt spent.
    last = await runPushRegistration(deps, last);
    expect(registered).toEqual([]);

    signIn('user-a');
    last = await runPushRegistration(deps, last);

    signIn(null);
    last = await runPushRegistration(deps, last);

    signIn('user-b');
    last = await runPushRegistration(deps, last);

    /**
     * The failure this prevents: the server's upsert is token-keyed and transfers ownership on
     * re-registration, so without the second write the row stays with A — and A's reminders
     * arrive on B's phone while B receives none.
     */
    expect(registered).toEqual([
      { token: 'device-token-1', userId: 'user-a' },
      { token: 'device-token-1', userId: 'user-b' },
    ]);
  });

  it('does not re-register the same account on a repeated pass', async () => {
    const { deps, registered, signIn } = harness();
    signIn('user-a');

    let last = await runPushRegistration(deps, null);
    last = await runPushRegistration(deps, last);
    last = await runPushRegistration(deps, last);

    expect(registered).toHaveLength(1);
  });

  it('never asks for permission while signed out', async () => {
    let asked = 0;
    const { deps } = harness({ getPermission: async () => 'undetermined', requestPermission: async () => { asked += 1; return 'granted'; } });

    await runPushRegistration(deps, null);

    // iOS gives one system dialog per install. Spending it on a launch with no account to
    // attach a token to wastes the only chance this app gets.
    expect(asked).toBe(0);
  });

  it('stops after a declined prompt without fetching a token', async () => {
    let tokenReads = 0;
    const { deps, registered, signIn } = harness({
      getPermission: async () => 'undetermined',
      requestPermission: async () => 'denied',
      getDeviceToken: async () => { tokenReads += 1; return 'device-token-1'; },
    });
    signIn('user-a');

    await runPushRegistration(deps, null);

    expect(tokenReads).toBe(0);
    expect(registered).toEqual([]);
  });
});

/**
 * CB-14 round three. The two lifecycle blockers, both of which lose a write silently.
 */
describe('createPushRegistrationRunner', () => {
  function harness(getDeviceToken?: () => Promise<string | null>) {
    const registered: { token: string; userId: string }[] = [];
    let userId: string | null = null;
    const deps: PushRegistrationDeps = {
      isDevice: () => true,
      getUserId: async () => userId,
      getPermission: async () => 'granted',
      requestPermission: async () => 'granted',
      getDeviceToken: getDeviceToken ?? (async () => 'device-token-1'),
      register: async (args) => { registered.push(args); },
    };
    return { deps, registered, signIn: (id: string | null) => { userId = id; } };
  }

  it('does not drop an account switch that arrives mid-pass', async () => {
    /**
     * The blocker: with a boolean guard, B's trigger returned immediately because A's pass was
     * still running, and nothing queued a rerun — so B never registered at all, and A's row
     * kept the device. A dropped trigger is worse than a duplicated one.
     */
    // Held in an object rather than a `let`, so control-flow narrowing does not decide the
    // promise executor never ran and type the binding as null.
    const gate: { release: () => void } = { release: () => {} };
    const held = new Promise<void>((resolve) => { gate.release = resolve; });
    let first = true;

    const { deps, registered, signIn } = harness(async () => {
      if (first) { first = false; await held; }
      return 'device-token-1';
    });

    signIn('user-a');
    const runner = createPushRegistrationRunner(deps);
    const aPass = runner.trigger('identity');

    // B signs in while A is still awaiting its token.
    signIn('user-b');
    await runner.trigger('identity');

    gate.release();
    await aPass;
    // Let the queued rerun drain.
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(registered.map((r) => r.userId)).toEqual(['user-a', 'user-b']);
  });

  it('refreshes on foreground even when nothing changed', async () => {
    /**
     * The other blocker, and a docblock that claimed a guarantee the code did not provide: the
     * hook grew an AppState trigger saying it refreshes `lastSeenAt` on a phone that is never
     * force-quit, then deduplicated it away — same account, same token, `shouldRegister` false,
     * no write. `lastSeenAt` is the server's only signal that a device is alive.
     */
    const { deps, registered, signIn } = harness();
    signIn('user-a');
    const runner = createPushRegistrationRunner(deps);

    await runner.trigger('identity');
    await runner.trigger('foreground');

    expect(registered).toHaveLength(2);
    expect(registered[1]).toEqual({ token: 'device-token-1', userId: 'user-a' });
  });

  it('still dedupes repeated identity passes, so session renders do not chatter', async () => {
    const { deps, registered, signIn } = harness();
    signIn('user-a');
    const runner = createPushRegistrationRunner(deps);

    await runner.trigger('identity');
    await runner.trigger('identity');
    await runner.trigger('identity');

    expect(registered).toHaveLength(1);
  });
});
