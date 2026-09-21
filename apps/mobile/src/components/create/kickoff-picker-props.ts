import type { KickoffParts } from '@/view-models/match';

/** Wall-clock parts, never a `Date`; the numbers are the clock at the pitch. */
export type KickoffPickerProps = {
  value: KickoffParts;
  onChange: (next: KickoffParts) => void;
  /** The squad's zone: "today" in the calendar is the pitch's today, not the phone's. */
  timeZone: string;
};
