/**
 * The only routes a remote notification may ask the app to open.
 *
 * Push payloads cross a trust boundary. Even though Calvin Ballers creates them today, treating
 * an arbitrary string as an Expo Router destination would turn a future transport or provider
 * mistake into navigation outside the intended match flow. Old payloads carried only `slug`;
 * new ones also carry `url`, so both forms remain usable across an app rollout.
 */
export type NotificationRoute = `/m/${string}` | "/squads";

export function notificationRoute(data: unknown): NotificationRoute | null {
  if (!data || typeof data !== 'object') return null;
  const value = data as Record<string, unknown>;

  if (typeof value.url === 'string') {
    if (value.url === '/squads') return '/squads';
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
  if (route === '/squads') return route;
  const slug = route.slice('/m/'.length);
  return refreshFocusedMatch(slug) ? null : route;
}
