import { useSyncExternalStore } from 'react';

import { pitchStyleSnapshot, setPitchStyle, subscribePitchStyle, type PitchStyle } from '@/lib/pitch-style';

/** The device's one-side pitch style and its setter, shared by every screen that draws one side. */
export function usePitchStyle(): [PitchStyle, (next: PitchStyle) => void] {
  const style = useSyncExternalStore(subscribePitchStyle, pitchStyleSnapshot, pitchStyleSnapshot);
  return [style, setPitchStyle];
}
