import * as Notifications from 'expo-notifications';
import {
  MATCH_CHECK_IN_NOTIFICATION_ACTION,
  MATCH_CHECK_IN_NOTIFICATION_CATEGORY,
} from '@campus-ball/shared/reminders';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { notifyFocusedMatch } from '@/lib/match-notification-events';
import {
  notificationResponseDestination,
  notificationRoute,
} from '@/view-models/notification-navigation';

if (Platform.OS !== 'web') {
  // A remote alert received while the app is open should still be visible. Without a handler,
  // iOS delivers the event to JavaScript but does not present the banner people expect.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

function receiveNotification(notification: Notifications.Notification): void {
  const route = notificationRoute(notification.request.content.data);
  if (!route) {
    console.info('[notifications] match event', { source: 'received', action: 'ignored' });
    return;
  }
  const handled = route.startsWith('/m/')
    ? notifyFocusedMatch(route.slice('/m/'.length))
    : false;
  console.info('[notifications] match event', {
    source: 'received',
    action: handled ? 'refreshed_current_match' : 'banner_only',
    route,
  });
}

function openNotification(
  response: Notifications.NotificationResponse,
  source: 'response' | 'cold_start',
): void {
  const route = notificationResponseDestination(
    response.notification.request.content.data,
    response.actionIdentifier,
    notifyFocusedMatch,
  );
  console.info('[notifications] match event', {
    source,
    action: route ? 'navigate' : 'refreshed_or_ignored',
    route,
  });
  if (route) router.push(route as never);
}

/** Presents foreground notifications and turns both warm and cold notification taps into routes. */
export function NotificationRuntime() {
  useEffect(() => {
    if (Platform.OS === 'web') return;

    void Notifications.setNotificationCategoryAsync(MATCH_CHECK_IN_NOTIFICATION_CATEGORY, [{
      identifier: MATCH_CHECK_IN_NOTIFICATION_ACTION,
      buttonTitle: "I'm here",
      options: {
        opensAppToForeground: true,
        isAuthenticationRequired: false,
        isDestructive: false,
      },
    }]).catch((cause: unknown) => {
      console.info('[notifications] could not register check-in action', { cause });
    });

    const initial = Notifications.getLastNotificationResponse();
    if (initial?.notification) {
      openNotification(initial, 'cold_start');
      // Do not replay the same tap if the root layout remounts after an account transition.
      void Notifications.clearLastNotificationResponseAsync();
    }

    const receivedSubscription = Notifications.addNotificationReceivedListener((notification) => {
      receiveNotification(notification);
    });
    const responseSubscription = Notifications.addNotificationResponseReceivedListener((response) => {
      openNotification(response, 'response');
    });
    return () => {
      receivedSubscription.remove();
      responseSubscription.remove();
    };
  }, []);

  return null;
}
