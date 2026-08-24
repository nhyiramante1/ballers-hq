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

/**
 * What a check-in says when its location was never actually enforced.
 *
 * `CHECKIN_GEOFENCE_BYPASS` exists so testers who are not standing at the venue can exercise the
 * flow, and the server already does the honest half: it measures the real distance, stores it,
 * and marks the row `verificationSkipped`. **Nothing rendered that.** A bypassed check-in was
 * pixel-identical to a verified one, on the number this product stakes its credibility on.
 *
 * **Silent when verification ran.** A line saying "we checked" on every normal check-in is noise
 * that trains people to stop reading it; the exception is the case that carries information.
 *
 * Deliberately does not apologise or alarm. The person did nothing wrong — an operator setting
 * decided this — so it states what was and was not established and stops.
 */
export function checkInVerificationNotice(skipped: boolean | undefined): string | null {
  return skipped === true
    ? 'Recorded without a location check — nobody confirmed you were at the venue.'
    : null;
}
