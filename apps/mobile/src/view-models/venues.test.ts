import type { Venue } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { describe, expect, it } from 'vitest';

import {
  canAddPitch,
  coordinatesFromPinReturn,
  groupVenues,
  mapsUrl,
  mergeVenues,
  pinPageUrl,
  venueChipLabel,
  venueSubtitle,
  venuesFromNearbyFailure,
  venuesNear,
} from './venues';

const venue = (overrides: Partial<Venue> = {}): Venue => ({
  id: '30000000-0000-4000-8000-000000000001',
  name: 'Phi Chi Field',
  area: 'Calvin University',
  lat: 42.93,
  lng: -85.58,
  checkinRadiusM: 120,
  ...overrides,
});

describe('squad pitches in the venue picker', () => {
  it('keeps every venue Recommended when the server predates squad pitches', () => {
    const groups = groupVenues([venue(), venue({ id: '30000000-0000-4000-8000-000000000002' })]);
    expect(groups.recommended).toHaveLength(2);
    expect(groups.squad).toEqual([]);
  });

  it('lists a squad pitch under the squad, with who added it and how many pitches', () => {
    const pitch = venue({ squadId: '40000000-0000-4000-8000-000000000001', addedByName: 'Riverside FC', pitchCount: 2 });
    expect(groupVenues([venue(), pitch]).squad).toEqual([pitch]);
    expect(venueSubtitle(pitch)).toBe('Added by Riverside FC · 2 pitches');
    expect(venueSubtitle(venue())).toBe('Calvin University');
  });

  it('lets owners and managers add a pitch, not members or archived squads', () => {
    expect(canAddPitch({ viewerRole: 'owner', isArchived: false })).toBe(true);
    expect(canAddPitch({ viewerRole: 'manager', isArchived: false })).toBe(true);
    expect(canAddPitch({ viewerRole: 'member', isArchived: false })).toBe(false);
    expect(canAddPitch({ viewerRole: 'owner', isArchived: true })).toBe(false);
    expect(canAddPitch(null)).toBe(false);
  });

  it('opens the platform maps app at the venue’s own coordinates', () => {
    expect(mapsUrl(venue(), 'ios')).toBe('https://maps.apple.com/?ll=42.93,-85.58&q=Phi%20Chi%20Field');
    expect(mapsUrl(venue(), 'android')).toBe('geo:42.93,-85.58?q=42.93,-85.58(Phi%20Chi%20Field)');
    expect(mapsUrl(venue(), 'web')).toContain('query=42.93,-85.58');
  });
});

describe('nearby check before adding a pitch', () => {
  it('finds an existing venue within 150 m, and ignores one across town', () => {
    const phiChi = venue();
    const acrossTown = venue({ id: '30000000-0000-4000-8000-000000000009', name: 'Grandville', lat: 42.91, lng: -85.76 });
    // About 80 m north of Phi Chi Field.
    expect(venuesNear([phiChi, acrossTown], 42.93072, -85.58).map((v) => v.name)).toEqual(['Phi Chi Field']);
    expect(venuesNear([acrossTown], 42.93072, -85.58)).toEqual([]);
  });

  it('recovers the authoritative nearby list when the server wins a create race', () => {
    const phiChi = venue();
    expect(venuesFromNearbyFailure(new ApiClientError(
      'venue_nearby',
      'A venue already exists nearby',
      { nearby: [phiChi] },
    ))).toEqual([phiChi]);
    expect(venuesFromNearbyFailure(new Error('offline'))).toEqual([]);
    expect(venuesFromNearbyFailure({ code: 'venue_nearby', details: { nearby: [{}] } })).toEqual([]);
  });
});

describe('Drop a pin (the site page returns the spot)', () => {
  it('opens the page at a starting spot when there is one', () => {
    expect(pinPageUrl('https://ball.nhyiramante.com/', { lat: 42.93, lng: -85.58 }))
      .toBe('https://ball.nhyiramante.com/pick-location?lat=42.930000&lng=-85.580000');
    expect(pinPageUrl('https://ball.nhyiramante.com', null)).toBe('https://ball.nhyiramante.com/pick-location');
  });

  it('reads a valid return and refuses anything else', () => {
    expect(coordinatesFromPinReturn('realballers://venue-pin?lat=51.507400&lng=-0.127800')).toEqual({ lat: 51.5074, lng: -0.1278 });
    expect(coordinatesFromPinReturn('realballers://venue-pin?lat=95&lng=0')).toBeNull();
    expect(coordinatesFromPinReturn('realballers://venue-pin?lat=51.5')).toBeNull();
    expect(coordinatesFromPinReturn('realballers://venue-pin.evil?lat=1&lng=1')).toBeNull();
    expect(coordinatesFromPinReturn('realballers://venue-pin/another-path?lat=1&lng=1')).toBeNull();
    expect(coordinatesFromPinReturn('https://evil.example/venue-pin?lat=1&lng=1')).toBeNull();
  });
});

describe('neutral organiser scheduling (Codex New review P1)', () => {
  it('adds the entered squads’ pitches to the organiser’s own list, each once', () => {
    const own = [venue()];
    const entered = venue({ id: '30000000-0000-4000-8000-000000000007', name: 'Lakeshore Park', squadId: '40000000-0000-4000-8000-000000000002', addedByName: 'Lakeshore FC' });
    expect(mergeVenues(own, [entered, venue(), entered]).map((v) => v.name)).toEqual(['Phi Chi Field', 'Lakeshore Park']);
  });

  it('labels a squad pitch chip with its squad', () => {
    expect(venueChipLabel(venue({ squadId: '40000000-0000-4000-8000-000000000002', addedByName: 'Lakeshore FC', name: 'Lakeshore Park' })))
      .toBe('Lakeshore Park · Lakeshore FC');
    expect(venueChipLabel(venue())).toBe('Phi Chi Field');
  });
});
