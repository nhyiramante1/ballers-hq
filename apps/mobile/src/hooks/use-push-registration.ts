import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { useCallback, useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { useMatchApi } from '@/hooks/use-match-api';
import { pushRegistrationStep, shouldRegister, type PushPermission } from '@/view-models/push-registration';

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
 * ## Why it runs on every app open
 *
 * Registration is an idempotent upsert whose real product is `lastSeenAt`. The contract says
 * it plainly: *a device whose registration silently stopped refreshing is the failure mode
 * that makes push go quiet without any error anywhere.* Once-per-install would remove the
 * server's only means of telling a live device from a dead one.
 *
 * ## What it deliberately does not do
 *
 * **No UI, no error surfaced, no retry.** A person who declines notifications has answered
 * the question, and a failed registration is not something they can act on — the reminders
 * simply do not arrive, which is the state they chose or a fault that is ours. An alert here
 * would interrupt somebody about a background concern they did not raise.
 */
export function usePushRegistration(isSignedIn: boolean) {
  const api = useMatchApi();
  // Session-scoped rather than persisted: `lastSeenAt` should refresh when the app is
  // launched, and a stored flag would suppress exactly that.
  const registeredThisSession = useRef(false);
  const lastRegisteredToken = useRef<string | null>(null);

  const register = useCallback(async () => {
    const existing = await Notifications.getPermissionsAsync();
    const step = pushRegistrationStep({
      isDevice: Device.isDevice,
      isSignedIn,
      permission: existing.status as PushPermission,
    });

    if (step.action === 'skip') return;

    if (step.action === 'ask') {
      const asked = await Notifications.requestPermissionsAsync();
      // Re-derived rather than assumed: a person can decline the system dialog, and
      // continuing here would call `getDevicePushTokenAsync` on a denial.
      if (asked.status !== 'granted') return;
    }

    const { data: token } = await Notifications.getDevicePushTokenAsync();
    if (typeof token !== 'string' || token.length === 0) return;

    if (!shouldRegister({
      token,
      lastRegisteredToken: lastRegisteredToken.current,
      registeredThisSession: registeredThisSession.current,
    })) return;

    await api.registerPushToken({
      token,
      // `push_tokens.platform` narrows to these two, and the sender picks its transport from
      // it. `Platform.OS` is also 'web' in this codebase, which has no device token to get
      // here with — so the cast is at the one boundary where the value is already known.
      platform: Platform.OS === 'android' ? 'android' : 'ios',
    });
    lastRegisteredToken.current = token;
    registeredThisSession.current = true;
  }, [api, isSignedIn]);

  useEffect(() => {
    /**
     * Swallowed on purpose, and this is the one line worth arguing with. A permission read,
     * a token fetch or the register call can each reject — on a simulator, offline, or with
     * a server that has no push configured. None of those are actionable by the person
     * holding the phone, and an unhandled rejection in a effect would be worse than silence.
     *
     * The cost is real: a registration that never succeeds looks identical to one that did.
     * The server's answer to that is `lastSeenAt` going stale, which is where it belongs —
     * a device cannot reliably report its own absence.
     */
    void register().catch(() => undefined);
  }, [register]);
}
