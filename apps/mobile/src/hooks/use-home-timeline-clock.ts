import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState } from 'react-native';

export const HOME_TIMELINE_REFRESH_MS = 30_000;

export function useHomeTimelineClock(refresh: () => Promise<void>, shouldRefresh: (now: Date) => boolean): Date {
  const [now, setNow] = useState(() => new Date());
  useFocusEffect(useCallback(() => {
    let active = true;
    let refreshing = false;
    const tick = (foreground = false) => {
      if (!active || (AppState.currentState != null && AppState.currentState !== 'active')) return;
      const at = new Date();
      setNow(at);
      if ((foreground || shouldRefresh(at)) && !refreshing) {
        refreshing = true;
        void refresh().catch(() => {}).finally(() => { refreshing = false; });
      }
    };
    setNow(new Date());
    // Re-evaluate at each tick so an idle Home can enter a poll window without a request.
    const timer = setInterval(() => tick(), HOME_TIMELINE_REFRESH_MS);
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') tick(true); });
    return () => { active = false; clearInterval(timer); subscription.remove(); };
  }, [refresh, shouldRefresh]));
  return now;
}
