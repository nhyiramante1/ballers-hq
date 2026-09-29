import { venueSchema, type Squad, type Venue } from '@campus-ball/shared/contract';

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

/**
 * A venue can appear after the client-side nearby read but before create reaches the server. The
 * server's 409 carries the authoritative list; recover it into the same confirmation UI instead of
 * leaving the owner with an error they cannot act on.
 */
export function venuesFromNearbyFailure(cause: unknown): Venue[] {
  if (cause === null || typeof cause !== 'object' || !('code' in cause) || cause.code !== 'venue_nearby') return [];
  const details = 'details' in cause ? cause.details : null;
  if (details === null || typeof details !== 'object' || !('nearby' in details)) return [];
  const parsed = venueSchema.array().safeParse(details.nearby);
  return parsed.success ? parsed.data : [];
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
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'realballers:' || parsed.hostname !== 'venue-pin' || (parsed.pathname !== '' && parsed.pathname !== '/')) return null;
    const lat = Number(parsed.searchParams.get('lat'));
    const lng = Number(parsed.searchParams.get('lng'));
    if (!parsed.searchParams.has('lat') || !parsed.searchParams.has('lng')) return null;
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
    return { lat, lng };
  } catch {
    return null;
  }
}

/**
 * The venues a picker offers: the viewer's own list plus any extra the server authorises here (a
 * competition's entered-squad pitches for its organiser), each once, in that order.
 */
export function mergeVenues(own: readonly Venue[], extra: readonly Venue[]): Venue[] {
  const seen = new Set(own.map((venue) => venue.id));
  const merged = [...own];
  for (const venue of extra) {
    if (seen.has(venue.id)) continue;
    seen.add(venue.id);
    merged.push(venue);
  }
  return merged;
}

/** A short chip label: the name, and the squad for a squad pitch. */
export function venueChipLabel(venue: Venue): string {
  return venue.squadId ? `${venue.name} · ${venue.addedByName ?? venue.area}` : venue.name;
}
