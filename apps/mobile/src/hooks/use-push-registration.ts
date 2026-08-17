import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { useCallback, useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { useMatchApi } from '@/hooks/use-match-api';
import {
  pushRegistrationStep,
  shouldRegister,
  type LastRegistration,
  type PushPermission,
} from '@/view-models/push-registration';

/**
 * Registers this device for the reminders CB-14's transport sends — the mobile half.
 *
 * **Deliberately the thinnest layer in the feature.** Every rule about *when* to ask or
 * register is in `view-models/push-registration.ts`, where a test can reach it; this file is
 * the part that cannot be tested here at all, because an APNs token requires a real device
 * and a real build. Keeping it small is the only defence available.
 *
 * ## The device token, not the Expo token
 *
 * `getDevicePushTokenAsync` returns the native APNs token. `getExpoPushTokenAsync` returns a
 * token for Expo's relay, which this project does not use — `apns.ts` signs a provider JWT
 * and posts to Apple directly. **Registering the wrong one fails in the worst available
 * way**: Apple answers `BadDeviceToken`, `apns.ts` treats that as a dead device and deletes
 * the row, so the phone goes permanently quiet after a registration that reported success.
 *
 * ## Identity comes from `me()`, and that is the point rather than a convenience
 *
 * The account is read on every pass rather than trusted from a flag. Codex New found what a
 * boolean costs: A signs out and B signs in without restarting, the token is unchanged, and a
 * "already registered this session" guard skips the call — leaving the server's token-keyed
 * row owned by A, so **A's reminders arrive on B's phone**. Asking who is signed in is one
 * request, and it is the same request that tells us whether anybody is.
 *
 * ## What it deliberately does not do
 *
 * **No UI, no error surfaced, no retry.** Somebody who declines notifications has answered
 * the question, and a failed registration is not something they can act on.
 */
export function usePushRegistration() {
  const api = useMatchApi();
  /**
   * Session-scoped rather than persisted: `lastSeenAt` should refresh when the app is
   * launched, and a stored value would suppress exactly that.
   */
  const last = useRef<LastRegistration | null>(null);

  const register = useCallback(async () => {
    if (!Device.isDevice) return;

    /**
     * A failure here means signed out, offline, or a server that cannot answer — all of which
     * mean "do not register", and none of which the reader can act on. Resolved before the
     * permission prompt so a signed-out launch never spends the one dialog iOS gives us.
     */
    const userId = await api.me().then((me) => me.id).catch(() => null);

    const existing = await Notifications.getPermissionsAsync();
    const step = pushRegistrationStep({
      isDevice: true,
      userId,
      permission: existing.status as PushPermission,
    });

    if (step.action === 'skip') return;
    if (userId === null) return;

    if (step.action === 'ask') {
      const asked = await Notifications.requestPermissionsAsync();
      // Re-derived rather than assumed: somebody can decline the system dialog, and
      // continuing would call `getDevicePushTokenAsync` on a denial.
      if (asked.status !== 'granted') return;
    }

    const { data: token } = await Notifications.getDevicePushTokenAsync();
    if (typeof token !== 'string' || token.length === 0) return;

    if (!shouldRegister({ token, userId, last: last.current })) return;

    await api.registerPushToken({
      token,
      // `push_tokens.platform` narrows to these two, and the sender picks its transport from
      // it. `Platform.OS` is also 'web' in this codebase, which has no device token to get
      // here with — so the narrowing is at the one boundary where the value is already known.
      platform: Platform.OS === 'android' ? 'android' : 'ios',
    });
    last.current = { token, userId };
  }, [api]);

  useEffect(() => {
    /**
     * Swallowed on purpose, and this is the line worth arguing with. A permission read, a
     * token fetch or the register call can each reject — on a simulator, offline, or against
     * a server with no push configured. None are actionable by the person holding the phone,
     * and an unhandled rejection in an effect would be worse than silence.
     *
     * The cost is real: a registration that never succeeds looks identical to one that did.
     * The server's answer is `lastSeenAt` going stale, which is where it belongs — a device
     * cannot reliably report its own absence.
     */
    void register().catch(() => undefined);
  }, [register]);
}
