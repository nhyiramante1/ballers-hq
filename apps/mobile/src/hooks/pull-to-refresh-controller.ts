import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

export const PULL_TO_REFRESH_DISTANCE = 130;
export type PullStage = 'idle' | 'pulling' | 'armed' | 'refreshing';

export function pullStage(offsetY: number, refreshing: boolean): PullStage {
  if (refreshing) return 'refreshing';
  if (offsetY <= -PULL_TO_REFRESH_DISTANCE) return 'armed';
  if (offsetY < -12) return 'pulling';
  return 'idle';
}

type ScrollEvent = NativeSyntheticEvent<NativeScrollEvent>;

export function createPullToRefreshController(options: {
  refresh: () => Promise<unknown>;
  show: (stage: PullStage) => void;
  scrollTo: (position: { x: number; y: number; animated: false }) => void;
}) {
  let active = true;
  let busy = false;
  let dragging = false;
  let canRefresh = false;
  let startOffset = 0;
  let offset = 0;
  let insetTop = 0;
  let insetBottom = 0;
  let contentHeight: number | null = null;
  let viewportHeight: number | null = null;
  let stage: PullStage = 'idle';

  const show = (next: PullStage) => {
    if (stage === next) return;
    stage = next;
    if (active) options.show(next);
  };
  const read = (event: ScrollEvent) => {
    const data = event.nativeEvent;
    if (Number.isFinite(data.contentOffset.y)) offset = data.contentOffset.y;
    if (Number.isFinite(data.contentInset?.top)) insetTop = data.contentInset.top;
    if (Number.isFinite(data.contentInset?.bottom)) insetBottom = data.contentInset.bottom;
    if (contentHeight === null && Number.isFinite(data.contentSize?.height)) contentHeight = data.contentSize.height;
    if (viewportHeight === null && data.layoutMeasurement?.height > 0) viewportHeight = data.layoutMeasurement.height;
  };
  const repair = () => {
    if (!active || dragging || contentHeight === null || viewportHeight === null) return;
    const minimum = 0 - insetTop;
    const maximum = Math.max(minimum, contentHeight - viewportHeight + insetBottom);
    const bounded = Math.max(minimum, Math.min(maximum, offset));
    if (Math.abs(bounded - offset) < 0.5) return;
    offset = bounded;
    options.scrollTo({ x: 0, y: bounded, animated: false });
  };
  const cancelGesture = () => {
    dragging = false;
    canRefresh = false;
    show(busy ? 'refreshing' : 'idle');
    repair();
  };
  const finish = () => {
    busy = false;
    show(dragging && canRefresh ? pullStage(offset + insetTop, false) : 'idle');
    repair();
  };

  return {
    resetViewport() {
      dragging = false;
      canRefresh = false;
      offset = 0;
      insetTop = 0;
      insetBottom = 0;
      contentHeight = null;
      viewportHeight = null;
      show(busy ? 'refreshing' : 'idle');
    },
    activate() { active = true; options.show(stage); repair(); },
    deactivate() { active = false; cancelGesture(); },
    cancelGesture,
    scrollProps: {
      scrollEventThrottle: 16,
      onScrollBeginDrag(event: ScrollEvent) {
        if (!active) return;
        read(event);
        dragging = true;
        canRefresh = !busy;
        startOffset = offset + insetTop;
        show(busy ? 'refreshing' : 'idle');
      },
      onScroll(event: ScrollEvent) {
        if (!active) return;
        read(event);
        show(busy ? 'refreshing' : dragging && canRefresh ? pullStage(offset + insetTop, false) : 'idle');
        if (!dragging && contentHeight !== null && viewportHeight !== null &&
          (offset > contentHeight + insetBottom || offset < -insetTop - viewportHeight)) repair();
      },
      onScrollEndDrag(event: ScrollEvent) {
        if (!active) return;
        read(event);
        const relative = offset + insetTop;
        const releasedPull = dragging && canRefresh && !busy &&
          relative <= -PULL_TO_REFRESH_DISTANCE && relative < startOffset - 12 &&
          (event.nativeEvent.velocity?.y ?? 0) <= 0;
        dragging = false;
        canRefresh = false;
        if (!releasedPull) { cancelGesture(); return; }
        busy = true;
        show('refreshing');
        repair();
        void Promise.resolve().then(options.refresh).catch(() => undefined).finally(finish);
      },
      onMomentumScrollEnd(event: ScrollEvent) {
        if (!active) return;
        read(event);
        cancelGesture();
      },
      onTouchCancel: cancelGesture,
      onContentSizeChange(_width: number, height: number) {
        if (!Number.isFinite(height) || height < 0) return;
        contentHeight = height;
        repair();
      },
      onLayout(event: LayoutChangeEvent) {
        const height = event.nativeEvent.layout.height;
        if (!Number.isFinite(height) || height <= 0) return;
        viewportHeight = height;
        repair();
      },
    },
  };
}
