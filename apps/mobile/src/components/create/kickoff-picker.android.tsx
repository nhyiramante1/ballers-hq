import { DatePickerDialog, TimePickerDialog } from '@expo/ui/jetpack-compose';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

import { mergeAndroidDate, mergeAndroidTime } from './kickoff-picker-merge';
import { isRepresentableOnDevice, partsToLocalDate, partsToUtcCalendarDate, type KickoffPickerProps } from './kickoff-picker-props';
import { kickoffDateLabel, kickoffTimeLabel } from './kickoff-picker-labels';

/**
 * The Android kickoff picker — CV-50.
 *
 * **Material offers dialogs where SwiftUI offers a field**, so the compact presentation the
 * owner chose is built here: a pressable showing the current value, and open state per dialog.
 * That divergence is why the two platforms are separate files.
 *
 * **The labels come from the parts, never from re-formatting a carrier.** The withdrawn
 * version formatted a carrier `Date` with `timeZone: TIMEZONE`, so a Tokyo phone displayed
 * 03:00 for a match the same screen would submit as 16:00. The parts *are* the wall time;
 * there is nothing left to convert for display.
 *
 * **Both merges are imported from a file a test can collect**, because everything in this one
 * is unreachable behind `requireNativeView`.
 */
export function KickoffPicker({ value, onChange }: KickoffPickerProps) {
  const theme = useTheme();
  const [open, setOpen] = useState<'date' | 'time' | null>(null);

  const field = { borderColor: theme.border, backgroundColor: theme.backgroundElement };
  // Two seeds, because the two dialogs read them differently: the date dialog works in UTC
  // calendar days, the time dialog in device clock fields.
  const dateSeed = partsToUtcCalendarDate(value).toISOString();
  /**
   * When the device's own zone skips this wall time there is no instant to seed with, so the
   * dialog opens at midday on the same day. **Unlike iOS, nothing is being displayed wrongly
   * here** — the labels above come from the parts and stay exact; this only affects where the
   * clock face starts once the host has explicitly opened it to choose again.
   */
  const timeSeed = (isRepresentableOnDevice(value)
    ? partsToLocalDate(value)
    : new Date(value.year, value.month - 1, value.day, 12, 0, 0, 0)).toISOString();

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Kickoff date, ${kickoffDateLabel(value)}`}
        onPress={() => setOpen('date')}
        style={[styles.field, field]}
      >
        <ThemedText>{kickoffDateLabel(value)}</ThemedText>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Kickoff time, ${kickoffTimeLabel(value)}`}
        onPress={() => setOpen('time')}
        style={[styles.field, field]}
      >
        <ThemedText>{kickoffTimeLabel(value)}</ThemedText>
      </Pressable>

      {open === 'date' ? (
        <DatePickerDialog
          initialDate={dateSeed}
          onDateSelected={(next) => {
            onChange(mergeAndroidDate(next, value));
            setOpen(null);
          }}
          onDismissRequest={() => setOpen(null)}
        />
      ) : null}

      {open === 'time' ? (
        <TimePickerDialog
          initialDate={timeSeed}
          onDateSelected={(next) => {
            onChange(mergeAndroidTime(next, value));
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
