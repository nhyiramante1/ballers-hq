import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { notificationRoute } from '@/view-models/notification-navigation';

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

function openNotification(notification: Notifications.Notification): void {
  const route = notificationRoute(notification.request.content.data);
  if (route) router.push(route as never);
}

/** Presents foreground notifications and turns both warm and cold notification taps into routes. */
export function NotificationRuntime() {
  useEffect(() => {
    if (Platform.OS === 'web') return;

    const initial = Notifications.getLastNotificationResponse();
    if (initial?.notification) {
      openNotification(initial.notification);
      // Do not replay the same tap if the root layout remounts after an account transition.
      void Notifications.clearLastNotificationResponseAsync();
    }

    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      openNotification(response.notification);
    });
    return () => subscription.remove();
  }, []);

  return null;
}
