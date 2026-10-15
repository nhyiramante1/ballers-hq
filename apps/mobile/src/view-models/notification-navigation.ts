import { MATCH_CHECK_IN_NOTIFICATION_ACTION } from '@campus-ball/shared/reminders';

/**
 * The only routes a remote notification may ask the app to open.
 *
 * Push payloads cross a trust boundary. Even though Ballers HQ creates them today, treating
 * an arbitrary string as an Expo Router destination would turn a future transport or provider
 * mistake into navigation outside the intended match flow. Old payloads carried only `slug`;
 * new ones also carry `url`, so both forms remain usable across an app rollout.
 */
export type NotificationRoute = `/m/${string}` | `/rate/${string}` | "/squads";
export type NotificationDestination = NotificationRoute | `/m/${string}?checkin=1`;

export function notificationRoute(data: unknown): NotificationRoute | null {
  if (!data || typeof data !== 'object') return null;
  const value = data as Record<string, unknown>;

  if (typeof value.url === 'string') {
    if (value.url === '/squads') return '/squads';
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
  if (route === '/squads' || route.startsWith('/rate/')) return route;
  const slug = route.slice('/m/'.length);
  return refreshFocusedMatch(slug) ? null : route;
}

/** The interactive action always opens the resolver; it must not be swallowed by in-place refresh. */
export function notificationResponseDestination(
  data: unknown,
  actionIdentifier: string,
  refreshFocusedMatch: (slug: string) => boolean,
): NotificationDestination | null {
  const route = notificationRoute(data);
  if (actionIdentifier === MATCH_CHECK_IN_NOTIFICATION_ACTION) {
    return route?.startsWith('/m/') ? `${route as `/m/${string}`}?checkin=1` : null;
  }
  return notificationDestination(data, refreshFocusedMatch);
}
