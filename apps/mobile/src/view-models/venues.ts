import type { Squad, Venue } from '@campus-ball/shared/contract';

/**
 * **Squad pitches — owner, 2026-09-28.** The curated list becomes "Recommended"; a pitch a squad's
 * owner or manager added is listed under "Your squad's pitches". A server that predates squad pitches
 * sends no `squadId`, so everything lands in Recommended and the picker looks as it always did.
 */
export type VenueGroups = { recommended: Venue[]; squad: Venue[] };

export function groupVenues(venues: readonly Venue[]): VenueGroups {
  const recommended: Venue[] = [];
  const squad: Venue[] = [];
  for (const venue of venues) (venue.squadId ? squad : recommended).push(venue);
  return { recommended, squad };
}

/** The line under a venue's name: where it is, or which squad added it, plus its pitch count. */
export function venueSubtitle(venue: Venue): string {
  const origin = venue.squadId ? `Added by ${venue.addedByName ?? venue.area}` : venue.area;
  const pitches = venue.pitchCount && venue.pitchCount > 1 ? ` · ${venue.pitchCount} pitches` : '';
  return `${origin}${pitches}`;
}

/** Owners and managers add pitches (owner decision, 2026-09-28); members and archived squads do not. */
export function canAddPitch(squad: Pick<Squad, 'viewerRole' | 'isArchived'> | null | undefined): boolean {
  if (!squad || squad.isArchived) return false;
  return squad.viewerRole === 'owner' || squad.viewerRole === 'manager';
}

/**
 * **"Open in Maps"** — directions without a map inside the app. Apple Maps on iOS, the platform's
 * geo handler on Android, Google Maps on the web; each drops a pin at the venue's own coordinates,
 * labelled with its name, rather than searching for the name and guessing.
 */
export function mapsUrl(venue: Pick<Venue, 'name' | 'lat' | 'lng'>, os: string): string {
  const label = encodeURIComponent(venue.name);
  const ll = `${venue.lat},${venue.lng}`;
  if (os === 'ios') return `https://maps.apple.com/?ll=${ll}&q=${label}`;
  if (os === 'android') return `geo:${ll}?q=${ll}(${label})`;
  return `https://www.google.com/maps/search/?api=1&query=${ll}`;
}

/** Within this distance an existing venue is probably the same pitch (matches the server's rule). */
export const NEARBY_VENUE_METRES = 150;

/** Existing venues within `NEARBY_VENUE_METRES` of a point, nearest first — "Is this Phi Chi Field?". */
export function venuesNear(venues: readonly Venue[], lat: number, lng: number): Venue[] {
  return venues
    .map((venue) => ({ venue, metres: distanceMetres(lat, lng, venue.lat, venue.lng) }))
    .filter((row) => row.metres <= NEARBY_VENUE_METRES)
    .sort((a, b) => a.metres - b.metres)
    .map((row) => row.venue);
}

function distanceMetres(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLng = (lng2 - lng1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Where the app's Drop a pin page returns: `realballers://venue-pin?lat=…&lng=…`. */
export const PIN_RETURN_URL = 'realballers://venue-pin';

/** The site page that places the pin, starting at `start` when the app knows a sensible spot. */
export function pinPageUrl(origin: string, start: { lat: number; lng: number } | null): string {
  const base = `${origin.replace(/\/$/, '')}/pick-location`;
  return start ? `${base}?lat=${start.lat.toFixed(6)}&lng=${start.lng.toFixed(6)}` : base;
}

/** Coordinates from the page's return URL, or null for anything that is not a valid pin. */
export function coordinatesFromPinReturn(url: string): { lat: number; lng: number } | null {
  if (!url.startsWith(PIN_RETURN_URL)) return null;
  const query = url.slice(url.indexOf('?') + 1);
  const params = new Map(query.split('&').map((pair) => {
    const [key = '', value = ''] = pair.split('=');
    return [decodeURIComponent(key), decodeURIComponent(value)] as const;
  }));
  const lat = Number(params.get('lat'));
  const lng = Number(params.get('lng'));
  if (!params.has('lat') || !params.has('lng')) return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}
