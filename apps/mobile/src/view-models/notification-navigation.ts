import {
  MATCH_CHECK_IN_NOTIFICATION_ACTION,
  MATCH_NOT_COMING_NOTIFICATION_ACTION,
  MATCH_ON_MY_WAY_NOTIFICATION_ACTION,
  isMatchCheckInAction,
  type MatchCheckInAction,
} from '@campus-ball/shared/reminders';

/**
 * The only routes a remote notification may ask the app to open.
 *
 * Push payloads cross a trust boundary. Even though Ballers HQ creates them today, treating
 * an arbitrary string as an Expo Router destination would turn a future transport or provider
 * mistake into navigation outside the intended match flow. Old payloads carried only `slug`;
 * new ones also carry `url`, so both forms remain usable across an app rollout.
 */
export type NotificationRoute = `/m/${string}` | `/rate/${string}` | `/check-in/${string}` | "/squads" | '/recruiting';
export type NotificationDestination = NotificationRoute | `/m/${string}?checkin=1`;

export function notificationRoute(data: unknown): NotificationRoute | null {
  if (!data || typeof data !== 'object') return null;
  const value = data as Record<string, unknown>;

  if (typeof value.url === 'string') {
    if (value.kind === 'og_check_in' && /^\/check-in\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.url)) {
      return value.url as `/check-in/${string}`;
    }
    if (value.url === '/squads') return '/squads';
    if (value.url === '/recruiting') return '/recruiting';
    if (/^\/rate\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.url)) {
      return value.url as `/rate/${string}`;
    }
    const match = /^\/m\/([A-Za-z0-9_-]+)$/.exec(value.url);
    if (match?.[1]) return `/m/${match[1]}`;
  }

  if (typeof value.slug === 'string' && /^[A-Za-z0-9_-]+$/.test(value.slug)) {
    return `/m/${value.slug}`;
  }
  return null;
}

/**
 * Refreshes an already-focused match in place; otherwise returns the safe route to open.
 * Keeping the choice pure makes foreground receipt and notification taps obey one rule.
 */
export function notificationDestination(
  data: unknown,
  refreshFocusedMatch: (slug: string) => boolean,
): NotificationRoute | null {
  const route = notificationRoute(data);
  if (!route) return null;
  if (route === '/squads' || route === '/recruiting' || route.startsWith('/rate/') || route.startsWith('/check-in/')) return route;
  const slug = route.slice('/m/'.length);
  return refreshFocusedMatch(slug) ? null : route;
}

/**
 * Which answer the player tapped, and where that answer is given.
 *
 * **Every interactive action opens the resolver and must not be swallowed by in-place refresh** —
 * the original reason this function exists. #273 adds two more answers to the same category, and
 * they follow the established shape exactly: the match route plus a query flag the screen reads,
 * so the notification layer stays free of any knowledge about check-in, ETAs or dropping out.
 *
 * **The map is a `Record` over the action ids**, so an action registered on the category without
 * a destination here is a compile error rather than a tap that opens the match screen and leaves
 * the person wondering which button they pressed.
 */
const ACTION_FLAG: Record<MatchCheckInAction, string> = {
  [MATCH_CHECK_IN_NOTIFICATION_ACTION]: 'checkin=1',
  [MATCH_ON_MY_WAY_NOTIFICATION_ACTION]: 'omw=1',
  [MATCH_NOT_COMING_NOTIFICATION_ACTION]: 'notcoming=1',
};

export function notificationResponseDestination(
  data: unknown,
  actionIdentifier: string,
  refreshFocusedMatch: (slug: string) => boolean,
): NotificationDestination | null {
  const route = notificationRoute(data);
  if (isMatchCheckInAction(actionIdentifier)) {
    const flag = ACTION_FLAG[actionIdentifier];
    return route?.startsWith('/m/') ? `${route as `/m/${string}`}?${flag}` : null;
  }
  return notificationDestination(data, refreshFocusedMatch);
}
