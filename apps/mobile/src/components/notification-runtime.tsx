import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { notifyFocusedMatch } from '@/lib/match-notification-events';
import { notificationDestination, notificationRoute } from '@/view-models/notification-navigation';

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
  notification: Notifications.Notification,
  source: 'response' | 'cold_start',
): void {
  const route = notificationDestination(notification.request.content.data, notifyFocusedMatch);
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

    const initial = Notifications.getLastNotificationResponse();
    if (initial?.notification) {
      openNotification(initial.notification, 'cold_start');
      // Do not replay the same tap if the root layout remounts after an account transition.
      void Notifications.clearLastNotificationResponseAsync();
    }

    const receivedSubscription = Notifications.addNotificationReceivedListener((notification) => {
      receiveNotification(notification);
    });
    const responseSubscription = Notifications.addNotificationResponseReceivedListener((response) => {
      openNotification(response.notification, 'response');
    });
    return () => {
      receivedSubscription.remove();
      responseSubscription.remove();
    };
  }, []);

  return null;
}
