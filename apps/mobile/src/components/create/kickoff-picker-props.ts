import type { KickoffParts } from '@/view-models/match';

/** Wall-clock parts, never a `Date`; the numbers are the clock at the pitch. */
export type KickoffPickerProps = {
  value: KickoffParts;
  onChange: (next: KickoffParts) => void;
  /** Used by the typed non-native fallback to reject wall times missing in the squad's zone. */
  timeZone: string;
};
