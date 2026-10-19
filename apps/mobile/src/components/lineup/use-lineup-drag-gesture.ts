import { useMemo, useRef } from 'react';
import { Platform } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';

// Movement owns the shirt; a stationary touch remains a tap. Scroll on the surrounding surface.
export const LINEUP_DRAG_DISTANCE_PT = 6;

type LineupDragCallbacks = {
  enabled?: boolean;
  onDrop?: (pageX: number, pageY: number) => void;
  onDragStart?: (pageX: number, pageY: number) => void;
  onDragMove?: (pageX: number, pageY: number) => void;
  onDragEnd?: () => void;
  onPress?: () => void;
};

/** One gesture contract for cards in the lineup list and markers on the pitch. */
export function useLineupDragGesture({
  enabled = true,
  onDrop,
  onDragStart,
  onDragMove,
  onDragEnd,
  onPress,
}: LineupDragCallbacks) {
  const dragActive = useRef(false);
  const ignorePressUntil = useRef(0);
  const callbacks = useRef({ onDrop, onDragStart, onDragMove, onDragEnd, onPress });
  callbacks.current = { onDrop, onDragStart, onDragMove, onDragEnd, onPress };

  return useMemo(() => {
    const gesture = Gesture.Pan()
    .enabled(enabled)
    .minDistance(LINEUP_DRAG_DISTANCE_PT)
    .maxPointers(1)
    .shouldCancelWhenOutside(false)
    .onBegin(() => { ignorePressUntil.current = 0; })
    .onStart((event) => {
      dragActive.current = true;
      callbacks.current.onDragStart?.(event.absoluteX, event.absoluteY);
    })
    .onUpdate((event) => {
      // The editor installs a window pointer tracker at drag start on web. Native gets
      // reliable viewport coordinates directly from Gesture Handler.
      if (Platform.OS !== 'web') callbacks.current.onDragMove?.(event.absoluteX, event.absoluteY);
    })
    .onEnd((event, success) => {
      if (success && dragActive.current) callbacks.current.onDrop?.(event.absoluteX, event.absoluteY);
    })
    .onFinalize(() => {
      if (!dragActive.current) return;
      dragActive.current = false;
      // Web mouseup can also synthesize a Pressable click. It must not select the shirt
      // after placing it; a genuinely new pointer-down clears this guard immediately.
      ignorePressUntil.current = Date.now() + 250;
      callbacks.current.onDragEnd?.();
    })
    // Hover rerenders must not replace the recognizer while it owns a finger.
    .runOnJS(true);
    return { gesture, onPress: () => {
      if (!dragActive.current && Date.now() >= ignorePressUntil.current) callbacks.current.onPress?.();
    } };
  }, [enabled]);
}
