import type { CheckInInput } from '@campus-ball/shared/contract';

type DeviceCoordinates = {
  latitude: number;
  longitude: number;
  accuracy: number | null;
};

export type CheckInLocationResult =
  | { ok: true; input: CheckInInput }
  | { ok: false; reason: 'unavailable' | 'not_precise_enough' };

/** Turns one fresh device measurement into the server's geofence input. */
export function checkInInputFromLocation(
  coordinates: DeviceCoordinates,
  venueRadiusM: number,
): CheckInLocationResult {
  const { latitude, longitude, accuracy } = coordinates;
  if (
    !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
    !Number.isFinite(longitude) || longitude < -180 || longitude > 180
  ) {
    return { ok: false, reason: 'unavailable' };
  }
  if (accuracy === null || !Number.isFinite(accuracy) || accuracy <= 0 || accuracy > venueRadiusM) {
    return { ok: false, reason: 'not_precise_enough' };
  }
  return {
    ok: true,
    input: { lat: latitude, lng: longitude, accuracyM: accuracy },
  };
}
