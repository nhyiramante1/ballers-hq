import type { Venue } from '@campus-ball/shared/contract';

/**
 * The pitch the Add a pitch screen just created, handed back to whichever picker opened it so the
 * picker can reload its list and select it. One slot, taken once: a module value rather than route
 * params, because the picker is returned to with `router.back()`.
 */
let created: Venue | null = null;

export function rememberCreatedVenue(venue: Venue): void {
  created = venue;
}

export function takeCreatedVenue(): Venue | null {
  const venue = created;
  created = null;
  return venue;
}
