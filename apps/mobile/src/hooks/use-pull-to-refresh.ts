import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { AppState, type ScrollView } from 'react-native';

import { createPullToRefreshController, type PullStage } from './pull-to-refresh-controller';

export { PULL_TO_REFRESH_DISTANCE, pullStage } from './pull-to-refresh-controller';
export type { PullStage } from './pull-to-refresh-controller';

export function usePullToRefresh(refresh: () => Promise<unknown>) {
  const [stage, setStage] = useState<PullStage>('idle');
  const scrollNodeRef = useRef<ScrollView | null>(null);
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  const controllerRef = useRef<ReturnType<typeof createPullToRefreshController> | null>(null);
  controllerRef.current ??= createPullToRefreshController({
    refresh: () => refreshRef.current(),
    show: setStage,
    scrollTo: (position) => scrollNodeRef.current?.scrollTo(position),
  });
  const controller = controllerRef.current;
  const scrollRef = useCallback((node: ScrollView | null) => {
    if (node !== null && node !== scrollNodeRef.current) controller.resetViewport();
    scrollNodeRef.current = node;
  }, [controller]);
  useFocusEffect(useCallback(() => {
    controller.activate();
    return () => controller.deactivate();
  }, [controller]));
  useEffect(() => {
    const subscription = AppState.addEventListener('change', controller.cancelGesture);
    return () => { subscription.remove(); controller.deactivate(); };
  }, [controller]);
  return { stage, scrollRef, scrollProps: controller.scrollProps };
}
