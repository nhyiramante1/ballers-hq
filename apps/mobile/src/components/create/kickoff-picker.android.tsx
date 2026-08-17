import { DatePickerDialog, TimePickerDialog } from '@expo/ui/jetpack-compose';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { LOCALE, TIMEZONE } from '@campus-ball/shared/config';
import { useTheme } from '@/hooks/use-theme';

import type { KickoffPickerProps } from './kickoff-picker-props';

/**
 * The Android kickoff picker — CV-50, and materially more code than the iOS half.
 *
 * **The two platforms diverge and this file is the evidence.** SwiftUI offers a controlled
 * `DatePicker` that renders as a compact field on its own. Material offers **dialogs** —
 * `DatePickerDialog` and `TimePickerDialog`, separately — so the compact field the owner
 * chose has to be built here: a pressable showing the current value, and open state per
 * dialog. A `Platform.OS` branch inside one component would have carried both shapes and
 * both sets of state, which is why these are separate files.
 *
 * **Both dialogs report a whole `Date`**, so the screen still holds one instant. The time
 * dialog returns the picked hour and minute on whatever day it was seeded with, so it is
 * seeded from the current value — otherwise confirming a time would silently move the date.
 */
export function KickoffPicker({ value, onChange }: KickoffPickerProps) {
  const theme = useTheme();
  const [open, setOpen] = useState<'date' | 'time' | null>(null);

  const dateLabel = new Intl.DateTimeFormat(LOCALE, {
    weekday: 'short', month: 'short', day: 'numeric', timeZone: TIMEZONE,
  }).format(value);
  const timeLabel = new Intl.DateTimeFormat(LOCALE, {
    hour: 'numeric', minute: '2-digit', hour12: true, timeZone: TIMEZONE,
  }).format(value);

  const field = { borderColor: theme.border, backgroundColor: theme.backgroundElement };

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Kickoff date, ${dateLabel}`}
        onPress={() => setOpen('date')}
        style={[styles.field, field]}
      >
        <ThemedText>{dateLabel}</ThemedText>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Kickoff time, ${timeLabel}`}
        onPress={() => setOpen('time')}
        style={[styles.field, field]}
      >
        <ThemedText>{timeLabel}</ThemedText>
      </Pressable>

      {open === 'date' ? (
        <DatePickerDialog
          initialDate={value.toISOString()}
          onDateSelected={(next) => {
            // Only the calendar day moved; the hour and minute stay as chosen.
            const merged = new Date(next);
            merged.setHours(value.getHours(), value.getMinutes(), 0, 0);
            onChange(merged);
            setOpen(null);
          }}
          onDismissRequest={() => setOpen(null)}
        />
      ) : null}

      {open === 'time' ? (
        <TimePickerDialog
          initialDate={value.toISOString()}
          onDateSelected={(next) => {
            // Seeded from the current value, so confirming a time cannot move the day.
            const merged = new Date(value);
            merged.setHours(next.getHours(), next.getMinutes(), 0, 0);
            onChange(merged);
            setOpen(null);
          }}
          onDismissRequest={() => setOpen(null)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  field: { flex: 1, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 12 },
});
