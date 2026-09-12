import { describe, expect, it } from 'vitest';

import {
  type ClientBuildPolicy,
  type UpdateGateState,
  initialUpdateGateState,
  parseClientBuild,
  parseClientBuildPolicy,
  storeUrl,
  updateGate,
  updateGateReducer,
} from './client-build';

const OFF: ClientBuildPolicy = { minimumBuild: 0, recommendedBuild: 0, appStoreUrl: null };
const policy = (minimumBuild: number, recommendedBuild: number): ClientBuildPolicy => ({
  minimumBuild,
  recommendedBuild,
  appStoreUrl: null,
});

describe('parseClientBuild', () => {
  it('reads the build the binary reports', () => {
    expect(parseClientBuild('19')).toBe(19);
    expect(parseClientBuild('114')).toBe(114);
  });

  /**
   * Web has no binary to ask. `Number(null)` and `Number('')` are both 0, and a build of 0 is
   * older than every threshold — so coercing here would blanket-block the web app the first time
   * the owner set a minimum.
   */
  it('has no answer where there is no binary', () => {
    expect(parseClientBuild(null)).toBeNull();
    expect(parseClientBuild(undefined)).toBeNull();
    expect(parseClientBuild('')).toBeNull();
    expect(parseClientBuild('   ')).toBeNull();
  });

  it('refuses anything that is not a plain whole number', () => {
    expect(parseClientBuild('1.0.0')).toBeNull();
    expect(parseClientBuild('19-beta')).toBeNull();
    expect(parseClientBuild('1e3')).toBeNull();
    expect(parseClientBuild('-19')).toBeNull();
    expect(parseClientBuild('nineteen')).toBeNull();
  });

  it('tolerates the padding a plist value can carry', () => {
    expect(parseClientBuild(' 19 ')).toBe(19);
  });
});

describe('updateGate', () => {
  /**
   * **Unset means zero means nothing happens, and this is the case that must never break.** The
   * feature ships switched off; the owner turns it on by setting a Vercel variable, deliberately.
   */
  it('does nothing at all while the thresholds are unset', () => {
    expect(updateGate(19, OFF, false)).toBe('none');
    expect(updateGate(1, OFF, false)).toBe('none');
  });

  it('blocks a build below the minimum', () => {
    expect(updateGate(18, policy(19, 19), false)).toBe('blocked');
  });

  it('nudges a build below the recommendation but at or above the minimum', () => {
    expect(updateGate(19, policy(19, 20), false)).toBe('nudge');
  });

  it('leaves a current build alone', () => {
    expect(updateGate(20, policy(19, 20), false)).toBe('none');
    expect(updateGate(21, policy(19, 20), false)).toBe('none');
  });

  /** The boundary both thresholds are named for: *below*, not *at*. */
  it('treats each threshold as the first acceptable build', () => {
    expect(updateGate(19, policy(19, 0), false)).toBe('none');
    expect(updateGate(19, policy(20, 0), false)).toBe('blocked');
  });

  /**
   * **A failed fetch is not an answer** — the rule CV-180 was reworked around, and here it is the
   * difference between a nag and a person locked out of a working app by a network blip.
   */
  it('shows nothing when the policy never arrived', () => {
    expect(updateGate(1, null, false)).toBe('none');
  });

  /** Unreadable build, same reasoning from the other side. */
  it('shows nothing when the build could not be read', () => {
    expect(updateGate(null, policy(99, 99), false)).toBe('none');
  });

  it('lets the nudge be waved away', () => {
    expect(updateGate(19, policy(0, 20), true)).toBe('none');
  });

  /** Dismissal is for the nudge only. The blocking screen is not negotiable. */
  it('does not let a dismissal get past the minimum', () => {
    expect(updateGate(18, policy(19, 20), true)).toBe('blocked');
  });

  /**
   * If the owner ever sets a recommendation below the minimum, the stricter one has to win rather
   * than the order of the checks deciding it by accident.
   */
  it('blocks rather than nudges when the thresholds are set the wrong way round', () => {
    expect(updateGate(15, policy(20, 10), false)).toBe('blocked');
  });
});

describe('parseClientBuildPolicy', () => {
  it('accepts the complete local policy shape', () => {
    expect(parseClientBuildPolicy({
      minimumBuild: 19,
      recommendedBuild: 20,
      appStoreUrl: 'https://apps.apple.com/app/id123',
    })).toEqual({
      minimumBuild: 19,
      recommendedBuild: 20,
      appStoreUrl: 'https://apps.apple.com/app/id123',
    });
  });

  it('fails open on an invalid threshold or store destination', () => {
    expect(parseClientBuildPolicy({
      minimumBuild: '19',
      recommendedBuild: 20,
      appStoreUrl: null,
    })).toBeNull();
    expect(parseClientBuildPolicy({
      minimumBuild: 19,
      recommendedBuild: 20,
      appStoreUrl: 'http://apps.apple.com/app/id123',
    })).toBeNull();
  });
});

describe('storeUrl', () => {
  it('builds the Play Store link from the package name', () => {
    expect(storeUrl('android', null, 'com.nhyiramante.realballers'))
      .toBe('market://details?id=com.nhyiramante.realballers');
  });

  it('uses the server-published HTTPS destination on iOS', () => {
    expect(storeUrl(
      'ios',
      'https://apps.apple.com/us/app/calvin-ballers/id6478123456',
      'com.nhyiramante.realballers',
    )).toBe('https://apps.apple.com/us/app/calvin-ballers/id6478123456');
  });

  /**
   * **The blocking screen has no other way out**, so an "Update" button that opens nothing would
   * strand somebody completely. Until the App Store record exists there is no iOS link to give,
   * and the screen has to say so in words instead.
   */
  it('has no iOS link while the App Store id is unknown', () => {
    expect(storeUrl('ios', null, 'com.nhyiramante.realballers')).toBeNull();
  });

  it('has no link on web, which does not install anything', () => {
    expect(storeUrl('web', 'https://apps.apple.com/app/id6478123456', 'com.nhyiramante.realballers'))
      .toBeNull();
  });

  it('does not expose a malformed or non-HTTPS iOS destination', () => {
    expect(storeUrl('ios', 'not a URL', 'com.nhyiramante.realballers')).toBeNull();
    expect(storeUrl('ios', 'http://apps.apple.com/app/id6478123456', 'com.nhyiramante.realballers'))
      .toBeNull();
  });
});

describe('the open lifecycle', () => {
  function open(from: UpdateGateState = initialUpdateGateState) {
    return updateGateReducer(from, { type: 'opened' });
  }

  it('asks for the policy on every open', () => {
    expect(open().effects).toEqual([{ type: 'fetch-policy' }]);
  });

  it('records the answer', () => {
    const answered = updateGateReducer(open().state, {
      type: 'policy-answered',
      policy: policy(19, 20),
    });

    expect(answered.state.policy).toEqual(policy(19, 20));
  });

  /**
   * **The recurring nudge, which is the owner's decision and the easiest thing here to get wrong.**
   * Dismissing must silence it for this open only; a dismissal that survived the next foreground
   * would quietly turn "remind me later" into "never".
   */
  it('brings the nudge back on the next open', () => {
    const seen = open().state;
    const dismissed = updateGateReducer(seen, { type: 'nudge-dismissed' });
    expect(dismissed.state.nudgeDismissedThisOpen).toBe(true);

    const reopened = open(dismissed.state);
    expect(reopened.state.nudgeDismissedThisOpen).toBe(false);
  });

  it('shows the nudge again after a reopen, end to end', () => {
    const answer = policy(0, 20);
    const answered = updateGateReducer(open().state, { type: 'policy-answered', policy: answer });
    const dismissed = updateGateReducer(answered.state, { type: 'nudge-dismissed' });

    expect(updateGate(19, dismissed.state.policy, dismissed.state.nudgeDismissedThisOpen))
      .toBe('none');

    const reopened = open(dismissed.state);
    expect(updateGate(19, reopened.state.policy, reopened.state.nudgeDismissedThisOpen))
      .toBe('nudge');
  });

  /** An open keeps what it already knew, so the nudge does not blink off while the refetch runs. */
  it('keeps the known policy across an open', () => {
    const answer = policy(19, 20);
    const answered = updateGateReducer(open().state, { type: 'policy-answered', policy: answer });

    expect(open(answered.state).state.policy).toEqual(answer);
  });

  /**
   * A failed refetch must not clear a policy already in hand — otherwise going offline is a way
   * past the blocking screen.
   */
  it('holds the last answer when a later fetch fails', () => {
    const answer = policy(19, 20);
    const answered = updateGateReducer(open().state, { type: 'policy-answered', policy: answer });
    const failed = updateGateReducer(answered.state, { type: 'policy-answered', policy: null });

    expect(failed.state.policy).toEqual(answer);
    expect(updateGate(18, failed.state.policy, false)).toBe('blocked');
  });

  /** And with nothing in hand, a failure still shows nothing. */
  it('stays silent when the very first fetch fails', () => {
    const failed = updateGateReducer(open().state, { type: 'policy-answered', policy: null });

    expect(failed.state.policy).toBeNull();
    expect(updateGate(1, failed.state.policy, false)).toBe('none');
  });
});
