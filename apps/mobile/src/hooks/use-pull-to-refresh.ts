import { useRef, useState } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

/**
 * **A pull, not a flick — owner, 2026-09-29.** Pull-to-refresh on Home and Squad, but "an accidental
 * swipe down" must not refresh. iOS's own control fires at roughly 60 pt; this asks for about twice
 * that, says so while you pull, and only refreshes when you let go past the line.
 */
export const PULL_TO_REFRESH_DISTANCE = 130;

export type PullStage = 'idle' | 'pulling' | 'armed' | 'refreshing';

/** Where a pull stands at this overscroll (negative `y` is content dragged down past the top). */
export function pullStage(offsetY: number, refreshing: boolean): PullStage {
  if (refreshing) return 'refreshing';
  if (offsetY <= -PULL_TO_REFRESH_DISTANCE) return 'armed';
  if (offsetY < -12) return 'pulling';
  return 'idle';
}

type ScrollEvent = NativeSyntheticEvent<NativeScrollEvent>;

export function usePullToRefresh(refresh: () => Promise<unknown>) {
  const [stage, setStage] = useState<PullStage>('idle');
  const current = useRef<PullStage>('idle');
  const busy = useRef(false);

  const show = (next: PullStage) => {
    if (current.current === next) return;
    current.current = next;
    setStage(next);
  };

  const onScroll = (event: ScrollEvent) => {
    show(pullStage(event.nativeEvent.contentOffset.y, busy.current));
  };

  const onScrollEndDrag = (event: ScrollEvent) => {
    if (busy.current || event.nativeEvent.contentOffset.y > -PULL_TO_REFRESH_DISTANCE) return;
    busy.current = true;
    show('refreshing');
    void Promise.resolve()
      .then(refresh)
      .catch(() => undefined)
      .finally(() => {
        busy.current = false;
        show('idle');
      });
  };

  return { stage, scrollProps: { onScroll, onScrollEndDrag, scrollEventThrottle: 16 } };
}
