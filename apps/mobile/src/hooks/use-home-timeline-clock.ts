import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState } from 'react-native';

export const HOME_TIMELINE_REFRESH_MS = 30_000;

export function useHomeTimelineClock(refresh: () => Promise<void>, shouldRefresh: boolean): Date {
  const [now, setNow] = useState(() => new Date());
  useFocusEffect(useCallback(() => {
    let active = true;
    let refreshing = false;
    const tick = () => {
      if (!active || (AppState.currentState != null && AppState.currentState !== 'active')) return;
      setNow(new Date());
      if (shouldRefresh && !refreshing) {
        refreshing = true;
        void refresh().catch(() => {}).finally(() => { refreshing = false; });
      }
    };
    setNow(new Date());
    const timer = setInterval(tick, HOME_TIMELINE_REFRESH_MS);
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') tick(); });
    return () => { active = false; clearInterval(timer); subscription.remove(); };
  }, [refresh, shouldRefresh]));
  return now;
}
