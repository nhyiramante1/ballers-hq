import { useMemo, useRef } from 'react';
import { Platform } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';

// A brief hold distinguishes pickup from a tap without making substitutions feel unresponsive.
export const LINEUP_DRAG_HOLD_MS = 120;

type LineupDragCallbacks = {
  enabled?: boolean;
  onDrop?: (pageX: number, pageY: number) => void;
  onDragStart?: (pageX: number, pageY: number) => void;
  onDragMove?: (pageX: number, pageY: number) => void;
  onDragEnd?: () => void;
};

/** One gesture contract for cards in the lineup list and markers on the pitch. */
export function useLineupDragGesture({
  enabled = true,
  onDrop,
  onDragStart,
  onDragMove,
  onDragEnd,
}: LineupDragCallbacks) {
  const dragActive = useRef(false);

  return useMemo(() => Gesture.Pan()
    .enabled(enabled)
    .activateAfterLongPress(LINEUP_DRAG_HOLD_MS)
    .minDistance(4)
    .onStart((event) => {
      dragActive.current = true;
      onDragStart?.(event.absoluteX, event.absoluteY);
    })
    .onUpdate((event) => {
      // The editor installs a window pointer tracker at drag start on web. Native gets
      // reliable viewport coordinates directly from Gesture Handler.
      if (Platform.OS !== 'web') onDragMove?.(event.absoluteX, event.absoluteY);
    })
    .onEnd((event) => onDrop?.(event.absoluteX, event.absoluteY))
    .onFinalize(() => {
      if (!dragActive.current) return;
      dragActive.current = false;
      onDragEnd?.();
    })
    .runOnJS(true), [enabled, onDragEnd, onDragMove, onDragStart, onDrop]);
}
