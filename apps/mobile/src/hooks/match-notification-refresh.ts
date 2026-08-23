type CancelDeferredRefresh = () => void;
type DeferRefresh = (callback: () => void) => CancelDeferredRefresh;

const deferUntilNotificationDispatchFinishes: DeferRefresh = (callback) => {
  const timeout = setTimeout(callback, 0);
  return () => clearTimeout(timeout);
};

/**
 * Keeps Expo notification delivery outside React's match-refresh lifecycle.
 *
 * Expo calls notification listeners from a native event dispatch. Starting a network request
 * and writing React state synchronously inside that dispatch can leave the currently focused,
 * gesture-heavy match screen unable to finish its own interaction work. Deferring one turn lets
 * notification presentation return first. Repeated delivery is coalesced, with at most one
 * trailing refresh when another event arrives while the first request is still running.
 */
export function createMatchNotificationRefresh(
  refresh: () => Promise<void>,
  defer: DeferRefresh = deferUntilNotificationDispatchFinishes,
) {
  let disposed = false;
  let running = false;
  let trailing = false;
  let cancelDeferred: CancelDeferredRefresh | null = null;

  const schedule = () => {
    if (disposed || cancelDeferred !== null) return;
    cancelDeferred = defer(() => {
      cancelDeferred = null;
      void run();
    });
  };

  const run = async () => {
    if (disposed) return;
    if (running) {
      trailing = true;
      return;
    }
    running = true;
    try {
      await refresh();
    } finally {
      running = false;
      if (trailing && !disposed) {
        trailing = false;
        schedule();
      }
    }
  };

  return {
    request() {
      if (disposed) return;
      if (running) {
        trailing = true;
        return;
      }
      schedule();
    },
    dispose() {
      disposed = true;
      trailing = false;
      cancelDeferred?.();
      cancelDeferred = null;
    },
  };
}

/** Wires the focused-slug event boundary to the deferred refresh scheduler. */
export function subscribeToFocusedMatchRefresh({
  slug,
  refresh,
  onMatched,
  defer,
}: {
  slug: string;
  refresh: () => Promise<void>;
  onMatched?: () => void;
  defer?: DeferRefresh;
}): () => void {
  const scheduler = createMatchNotificationRefresh(refresh, defer);
  const unsubscribe = subscribeToMatchNotifications((notifiedSlug) => {
    if (notifiedSlug !== slug) return false;
    onMatched?.();
    scheduler.request();
    return true;
  });
  return () => {
    unsubscribe();
    scheduler.dispose();
  };
}
import { subscribeToMatchNotifications } from '@/lib/match-notification-events';
