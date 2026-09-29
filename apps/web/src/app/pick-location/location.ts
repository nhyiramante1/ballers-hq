export type PickedCoordinate = Readonly<{ latitude: number; longitude: number }>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function validCoordinate(latitude: number, longitude: number): boolean {
  return Number.isFinite(latitude) && latitude >= -90 && latitude <= 90 &&
    Number.isFinite(longitude) && longitude >= -180 && longitude <= 180;
}

export function parseInitialCoordinate(input: {
  lat?: string | string[];
  lng?: string | string[];
}): PickedCoordinate | null {
  const lat = single(input.lat);
  const lng = single(input.lng);
  if (lat === undefined || lng === undefined || lat.trim() === "" || lng.trim() === "") {
    return null;
  }
  const latitude = Number(lat);
  const longitude = Number(lng);
  return validCoordinate(latitude, longitude) ? { latitude, longitude } : null;
}

export function roundedCoordinate(coordinate: PickedCoordinate): PickedCoordinate | null {
  if (!validCoordinate(coordinate.latitude, coordinate.longitude)) return null;
  const latitude = Number(coordinate.latitude.toFixed(6));
  const longitude = Number(coordinate.longitude.toFixed(6));
  return {
    latitude: Object.is(latitude, -0) ? 0 : latitude,
    longitude: Object.is(longitude, -0) ? 0 : longitude,
  };
}

export function pickerReturnUrl(coordinate: PickedCoordinate): string | null {
  const rounded = roundedCoordinate(coordinate);
  if (!rounded) return null;
  return `realballers://venue-pin?lat=${rounded.latitude.toFixed(6)}&lng=${rounded.longitude.toFixed(6)}`;
}
