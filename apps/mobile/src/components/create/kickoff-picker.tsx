import { useState } from 'react';
import { TextInput, View, StyleSheet } from 'react-native';

import { LOCALE, TIMEZONE } from '@campus-ball/shared/config';
import { useTheme } from '@/hooks/use-theme';
import { kickoffIsoFromParts } from '@/view-models/match';

import type { KickoffPickerProps } from './kickoff-picker-props';

/**
 * The non-native fallback — CV-50.
 *
 * **It exists so `@expo/ui` never enters a non-native module graph.** Its components call
 * `requireNativeView('ExpoUI', …)` at import time, which has no meaning on Expo web and would
 * break test collection in a node runner — the same failure CV-51's storage adapter hit, and
 * the reason that one is platform-split too.
 *
 * **Typed entry survives here and only here.** That is honest rather than ideal: this is the
 * one surface where CV-49's parsing problem is not deleted, because there is no native picker
 * to delete it. The web *app* has its own create form with real `<input type="date">`
 * elements, so the path that matters to a person is covered; this is Expo web, which is a
 * development target.
 *
 * It parses into the same `kickoffIsoFromParts` the pickers feed, so all three
 * implementations agree about what a wall time means — the disagreement CV-49 is about.
 */
export function KickoffPicker({ value, onChange }: KickoffPickerProps) {
  const theme = useTheme();
  const [dateText, setDateText] = useState(() =>
    new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(value));
  const [timeText, setTimeText] = useState(() =>
    new Intl.DateTimeFormat(LOCALE, {
      hour: 'numeric', minute: '2-digit', hour12: true, timeZone: TIMEZONE,
    }).format(value));

  /** Only reports upward when both halves parse; a half-typed date is not a kickoff. */
  function report(nextDate: string, nextTime: string) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(nextDate.trim());
    const time = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(nextTime.trim());
    if (!match || !time) return;
    const hour12 = Number(time[1]);
    const hour = (hour12 % 12) + (time[3]?.toUpperCase() === 'PM' ? 12 : 0);
    const iso = kickoffIsoFromParts({
      year: Number(match[1]),
      month: Number(match[2]),
      day: Number(match[3]),
      hour,
      minute: Number(time[2]),
    });
    onChange(new Date(iso));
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
        placeholder="4:00 PM"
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
