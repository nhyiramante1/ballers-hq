import { describe, expect, it } from 'vitest';

import { pushRegistrationStep, shouldRegister, type PushPermission } from './push-registration';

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
