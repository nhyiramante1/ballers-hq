import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { kickoffPartsFromText } from '@/view-models/match';

import { kickoffDateLabel, kickoffTimeLabel } from './kickoff-picker-labels';
import type { KickoffPickerProps } from './kickoff-picker-props';

/**
 * The non-native fallback — CV-50.
 *
 * **It exists so `@expo/ui` never enters a non-native module graph.** Its components call
 * `requireNativeView` at import time, which breaks test collection in a node runner and has no
 * meaning on Expo web — the same reason CV-51's storage adapter is platform-split.
 *
 * **It validates through `kickoffPartsFromText`, not its own regexes**, which was Codex New's fourth
 * blocker. The first version pattern-matched the two fields and passed the numbers straight
 * through: `2026-02-30` normalised to March 2 and submitted a **different match than the one
 * typed**, silently. It already rejects impossible calendar dates, out-of-range
 * hours, and — since this round — wall times that do not exist at the pitch. Reusing it means
 * this surface cannot be more permissive than the one that ships.
 *
 * Typed entry survives here and only here, which is honest rather than ideal: there is no
 * native picker on this target to delete it. The web *app* has its own form with real
 * `<input type="date">` elements, so the path a person actually uses is covered.
 */
export function KickoffPicker({ value, onChange, timeZone }: KickoffPickerProps) {
  const theme = useTheme();
  const [dateText, setDateText] = useState(() =>
    `${value.year}-${String(value.month).padStart(2, '0')}-${String(value.day).padStart(2, '0')}`);
  const [timeText, setTimeText] = useState(() => kickoffTimeLabel(value));

  /**
   * Reports only when both halves make a real kickoff. A half-typed date is not a value to
   * push upstream, and a `null` result covers every way it can fail to be one.
   */
  function report(nextDate: string, nextTime: string) {
    // Parts in, parts out. The first version validated with the since-removed `kickoffIso`
    // (CV-59) and then read the
    // resulting instant back with device-local getters, so in Tokyo a Detroit
    // `2026-08-22 16:30` was sent upstream as `2026-08-23 05:30`. Found by Codex New.
    const parts = kickoffPartsFromText(nextDate, nextTime, timeZone);
    if (parts === null) return;
    onChange(parts);
  }

  const field = { borderColor: theme.border, color: theme.text };

  return (
    <View style={styles.row}>
      <TextInput
        accessibilityLabel="Kickoff date"
        autoCapitalize="none"
        value={dateText}
        onChangeText={(next) => { setDateText(next); report(next, timeText); }}
        placeholder="YYYY-MM-DD"
        placeholderTextColor={theme.textSecondary}
        style={[styles.field, field]}
      />
      <TextInput
        accessibilityLabel="Kickoff time"
        autoCapitalize="characters"
        value={timeText}
        onChangeText={(next) => { setTimeText(next); report(dateText, next); }}
        placeholder={kickoffTimeLabel(value)}
        placeholderTextColor={theme.textSecondary}
        style={[styles.field, field]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  field: { flex: 1, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 12 },
});

/** Re-exported so a caller can label the field without importing the labels module. */
export { kickoffDateLabel };
