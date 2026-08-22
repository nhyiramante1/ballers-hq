import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';

import { useMatchApi } from '@/hooks/use-match-api';
import { useAuthClient } from '@/providers/auth-session-provider';
import {
  createPushRegistrationRunner,
  type PushPermission,
  type PushRegistrationDeps,
} from '@/view-models/push-registration';

const MATCH_CHANNEL_ID = 'match-updates';

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  // Android 13 does not surface its notification permission prompt until a channel exists.
  // This also gives match notifications a named home in Android's system settings.
  await Notifications.setNotificationChannelAsync(MATCH_CHANNEL_ID, {
    name: 'Match updates',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 150, 250],
    lightColor: '#55d982',
  });
}

function permissionState(status: Notifications.NotificationPermissionsStatus): PushPermission {
  if (Platform.OS === 'ios' && status.ios) {
    switch (status.ios.status) {
      case Notifications.IosAuthorizationStatus.AUTHORIZED:
      case Notifications.IosAuthorizationStatus.PROVISIONAL:
      case Notifications.IosAuthorizationStatus.EPHEMERAL:
        return 'granted';
      case Notifications.IosAuthorizationStatus.DENIED:
        return 'denied';
      case Notifications.IosAuthorizationStatus.NOT_DETERMINED:
        return 'undetermined';
    }
  }
  return status.status as PushPermission;
}

/**
 * Registers this device for the reminders CB-14's transport sends — the mobile half.
 *
 * **This file is only the IO and the triggers.** Every decision — whether to ask, whether to
 * write, what a changed account means — is in `view-models/push-registration.ts`, driven there
 * by `runPushRegistration` so a test can replay signed-out → A → B without a device. That
 * split exists because two rounds of review found the same failure twice: a correct rule that
 * nothing ever invoked.
 *
 * ## The device token, not the Expo token
 *
 * `getDevicePushTokenAsync` returns the native APNs token. `getExpoPushTokenAsync` returns a
 * token for Expo's relay, which this project does not use — `apns.ts` signs a provider JWT and
 * posts to Apple directly. **Registering the wrong one fails in the worst available way**:
 * Apple answers `BadDeviceToken`, `apns.ts` treats that as a dead device and deletes the row,
 * so the phone goes permanently quiet after a registration that reported success.
 *
 * ## Why there are two triggers rather than one mount
 *
 * The first version ran once, at mount, from an effect depending on a stable API object — so
 * it never observed a sign-in, a sign-out, or the account switch it had just been rewritten to
 * handle. Both triggers below are transitions the registration must survive:
 *
 * - **the session**, so signing in registers and switching accounts re-registers;
 * - **returning to the foreground**, so `lastSeenAt` refreshes on a phone that is never
 *   force-quit — which is most phones, and the case that makes a live device look dead.
 */
export function usePushRegistration() {
  const api = useMatchApi();
  const authClient = useAuthClient();
  /**
   * Subscribed, not read once — this is the observable identity the mount-only version lacked.
   *
   * **The cast is the same problem the provider already documents**, one layer out:
   * `@better-auth/expo` and `better-auth` resolve through different React peer sets in this
   * hoisted monorepo, so the inferred session type collapses even though the runtime value is
   * a normal session. The provider casts the plugin for that reason; this casts the read for
   * the same one, at one boundary, to the narrowest shape actually used.
   *
   * Only the id is taken. Nothing should depend on the rest of the session shape while its
   * type cannot be trusted.
   */
  const session = authClient.useSession() as unknown as {
    data?: { user?: { id?: string } } | null;
  };
  const userId = session.data?.user?.id ?? null;

  const deps = useRef<PushRegistrationDeps>({
    isDevice: () => Device.isDevice,
    getUserId: async () => null,
    getPermission: async () => {
      await ensureAndroidChannel();
      return permissionState(await Notifications.getPermissionsAsync());
    },
    requestPermission: async () =>
      permissionState(await Notifications.requestPermissionsAsync()),
    getDeviceToken: async () => {
      const { data } = await Notifications.getDevicePushTokenAsync();
      return typeof data === 'string' ? data : null;
    },
    register: async ({ token }) => {
      await api.registerPushToken({
        // `push_tokens.platform` narrows to these two, and the sender picks its transport from
        // it. `Platform.OS` is also 'web' here, which has no device token to arrive with.
        token,
        platform: Platform.OS === 'android' ? 'android' : 'ios',
      });
    },
  });
  // Rebound rather than rebuilt, so a changing identity does not recreate the dependency
  // object and retrigger the effect through the back door.
  deps.current.getUserId = async () => userId;

  /**
   * Serialisation, coalescing and the trigger policy all live in the runner, where a test can
   * hold one pass open and sign somebody else in underneath it. Created once: its `last` is
   * session-scoped on purpose, since `lastSeenAt` should refresh on a fresh launch and a
   * persisted value would suppress exactly that.
   */
  const runner = useRef(createPushRegistrationRunner(deps.current));

  useEffect(() => {
    void runner.current.trigger('identity').catch(() => undefined);

    const subscription = AppState.addEventListener('change', (state) => {
      // `foreground` writes unconditionally — that is what refreshes `lastSeenAt` on a phone
      // that is never force-quit, which is most phones and the case that makes a live device
      // look dead to the server.
      if (state === 'active') void runner.current.trigger('foreground').catch(() => undefined);
    });
    return () => subscription.remove();
    /**
     * `userId` is the dependency that matters: it re-runs on sign-in, sign-out and account
     * switch. Rejections are swallowed because a permission read, a token fetch or the write
     * can each fail on a simulator, offline, or against a server with no push configured —
     * none of which the person holding the phone can act on. The cost is real and the server
     * carries it: a registration that never succeeds looks identical to one that did, and
     * stale `lastSeenAt` is where that surfaces.
     */
  }, [userId]);
}
