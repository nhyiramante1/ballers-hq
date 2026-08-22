type MatchNotificationListener = (slug: string) => boolean;

const listeners = new Set<MatchNotificationListener>();

/**
 * Lets a focused match screen claim a notification for the match it already displays.
 *
 * This stays independent of React and Expo so notification receipt and match refresh share
 * one small, testable boundary. Returning `true` is important: a notification tap should not
 * push a slug resolver on top of the same match screen after that screen has already refreshed.
 */
export function notifyFocusedMatch(slug: string): boolean {
  let handled = false;
  for (const listener of listeners) handled = listener(slug) || handled;
  return handled;
}

export function subscribeToMatchNotifications(listener: MatchNotificationListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
