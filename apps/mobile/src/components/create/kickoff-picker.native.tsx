import { LOCALE } from '@campus-ball/shared/config';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { kickoffDateLabel, kickoffTimeLabel } from './kickoff-picker-labels';
import {
  calendarGrid,
  mergeCalendarDay,
  shiftCalendarMonth,
  twelveHourTime,
  twentyFourHourTime,
  type CalendarMonth,
  type Period,
} from './kickoff-picker-model';
import type { KickoffPickerProps } from './kickoff-picker-props';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;
const HOURS = Array.from({ length: 12 }, (_, index) => index + 1);
const MINUTES = Array.from({ length: 60 }, (_, index) => index);
const PERIODS: Period[] = ['AM', 'PM'];
const WHEEL_ROW_HEIGHT = 44;

/**
 * The native-app picker without a native picker dependency.
 *
 * The compact two-field trigger deliberately matches the former Android control and the
 * compact SwiftUI presentation. The sheets use only React Native primitives, so there is no
 * native module to autolink and no framework reference to WidgetKit.
 *
 * Values remain wall-clock parts from trigger to callback. Calendar arithmetic uses UTC only
 * to lay out a month; it never turns the selected kickoff into an instant in the phone's zone.
 * That keeps travel and device DST transitions from changing what the form will submit.
 */
export function KickoffPicker({ value, onChange }: KickoffPickerProps) {
  const theme = useTheme();
  const [open, setOpen] = useState<'date' | 'time' | null>(null);
  const [calendar, setCalendar] = useState<CalendarMonth>({ year: value.year, month: value.month });
  const initialTime = twelveHourTime(value.hour);
  const [draftTime, setDraftTime] = useState({
    hour: initialTime.hour,
    minute: value.minute,
    period: initialTime.period,
  });

  const field = { borderColor: theme.border, backgroundColor: theme.backgroundElement };

  function openDate() {
    setCalendar({ year: value.year, month: value.month });
    setOpen('date');
  }

  function openTime() {
    const visible = twelveHourTime(value.hour);
    setDraftTime({ hour: visible.hour, minute: value.minute, period: visible.period });
    setOpen('time');
  }

  function close() {
    setOpen(null);
  }

  return (
    <>
      <View style={styles.triggerRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Kickoff date, ${kickoffDateLabel(value)}`}
          accessibilityHint="Opens a calendar"
          accessibilityState={{ expanded: open === 'date' }}
          onPress={openDate}
          style={({ pressed }) => [styles.field, field, pressed && styles.pressed]}
        >
          <ThemedText>{kickoffDateLabel(value)}</ThemedText>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Kickoff time, ${kickoffTimeLabel(value)}`}
          accessibilityHint="Opens hour, minute, and AM or PM choices"
          accessibilityState={{ expanded: open === 'time' }}
          onPress={openTime}
          style={({ pressed }) => [styles.field, field, pressed && styles.pressed]}
        >
          <ThemedText>{kickoffTimeLabel(value)}</ThemedText>
        </Pressable>
      </View>

      <Modal
        animationType="fade"
        onRequestClose={close}
        presentationStyle="overFullScreen"
        transparent
        visible={open !== null}
      >
        <View style={styles.overlay}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close kickoff picker"
            onPress={close}
            style={StyleSheet.absoluteFill}
          />
          <View
            accessibilityViewIsModal
            style={[styles.sheet, { backgroundColor: theme.background, borderColor: theme.border }]}
          >
            <View style={styles.header}>
              <ThemedText type="section">{open === 'date' ? 'Choose date' : 'Choose time'}</ThemedText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close kickoff picker"
                onPress={close}
                style={({ pressed }) => [styles.closeButton, { borderColor: theme.border }, pressed && styles.pressed]}
              >
                <ThemedText type="smallBold">Close</ThemedText>
              </Pressable>
            </View>

            {open === 'date' ? (
              <CalendarPicker
                calendar={calendar}
                selected={value}
                onMove={setCalendar}
                onSelect={(day) => {
                  onChange(mergeCalendarDay(value, calendar, day));
                  close();
                }}
              />
            ) : null}

            {open === 'time' ? (
              <>
                <View style={styles.wheels}>
                  <TimeWheel
                    label="Hour"
                    options={HOURS}
                    selected={draftTime.hour}
                    format={(hour) => String(hour)}
                    onSelect={(hour) => setDraftTime((current) => ({ ...current, hour }))}
                  />
                  <TimeWheel
                    label="Minute"
                    options={MINUTES}
                    selected={draftTime.minute}
                    format={(minute) => String(minute).padStart(2, '0')}
                    onSelect={(minute) => setDraftTime((current) => ({ ...current, minute }))}
                  />
                  <TimeWheel
                    label="Period"
                    options={PERIODS}
                    selected={draftTime.period}
                    format={(period) => period}
                    onSelect={(period) => setDraftTime((current) => ({ ...current, period }))}
                  />
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Use ${draftTime.hour}:${String(draftTime.minute).padStart(2, '0')} ${draftTime.period}`}
                  onPress={() => {
                    onChange({
                      ...value,
                      hour: twentyFourHourTime(draftTime.hour, draftTime.period),
                      minute: draftTime.minute,
                    });
                    close();
                  }}
                  style={({ pressed }) => [
                    styles.doneButton,
                    { backgroundColor: theme.primary },
                    pressed && styles.pressed,
                  ]}
                >
                  <ThemedText type="label" style={{ color: theme.onPrimary }}>Use this time</ThemedText>
                </Pressable>
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </>
  );
}

function CalendarPicker({
  calendar,
  selected,
  onMove,
  onSelect,
}: {
  calendar: CalendarMonth;
  selected: KickoffPickerProps['value'];
  onMove: (next: CalendarMonth) => void;
  onSelect: (day: number) => void;
}) {
  const theme = useTheme();
  const monthLabel = new Intl.DateTimeFormat(LOCALE, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(calendar.year, calendar.month - 1, 1)));

  return (
    <View style={styles.calendar}>
      <View style={styles.monthHeader}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous month"
          onPress={() => onMove(shiftCalendarMonth(calendar, -1))}
          style={({ pressed }) => [styles.monthButton, { borderColor: theme.border }, pressed && styles.pressed]}
        >
          <ThemedText type="section">‹</ThemedText>
        </Pressable>
        <ThemedText type="smallBold" accessibilityRole="header">{monthLabel}</ThemedText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next month"
          onPress={() => onMove(shiftCalendarMonth(calendar, 1))}
          style={({ pressed }) => [styles.monthButton, { borderColor: theme.border }, pressed && styles.pressed]}
        >
          <ThemedText type="section">›</ThemedText>
        </Pressable>
      </View>

      <View style={styles.calendarGrid}>
        {WEEKDAYS.map((weekday, index) => (
          <View key={`${weekday}-${index}`} style={styles.daySlot}>
            <ThemedText type="caption" themeColor="textSecondary" importantForAccessibility="no">
              {weekday}
            </ThemedText>
          </View>
        ))}
        {calendarGrid(calendar).map((day, index) => {
          const isSelected = day !== null
            && calendar.year === selected.year
            && calendar.month === selected.month
            && day === selected.day;
          const fullLabel = day === null ? '' : new Intl.DateTimeFormat(LOCALE, {
            weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC',
          }).format(new Date(Date.UTC(calendar.year, calendar.month - 1, day)));

          return (
            <View key={index} style={styles.daySlot}>
              {day === null ? null : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={fullLabel}
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => onSelect(day)}
                  style={({ pressed }) => [
                    styles.dayButton,
                    isSelected && { backgroundColor: theme.primary },
                    pressed && styles.pressed,
                  ]}
                >
                  <ThemedText style={isSelected ? { color: theme.onPrimary } : undefined}>{day}</ThemedText>
                </Pressable>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}

function TimeWheel<T extends number | Period>({
  label,
  options,
  selected,
  format,
  onSelect,
}: {
  label: string;
  options: readonly T[];
  selected: T;
  format: (option: T) => string;
  onSelect: (option: T) => void;
}) {
  const theme = useTheme();
  const selectedIndex = Math.max(0, options.indexOf(selected));

  return (
    <View style={styles.wheelColumn}>
      <ThemedText type="caption" themeColor="textSecondary">{label}</ThemedText>
      <ScrollView
        accessibilityLabel={`${label} choices`}
        contentOffset={{ x: 0, y: Math.max(0, selectedIndex * WHEEL_ROW_HEIGHT - WHEEL_ROW_HEIGHT * 2) }}
        nestedScrollEnabled
        persistentScrollbar
        showsVerticalScrollIndicator
        style={[styles.wheel, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}
      >
        {options.map((option) => {
          const isSelected = option === selected;
          const visible = format(option);
          return (
            <Pressable
              key={visible}
              accessibilityRole="button"
              accessibilityLabel={`${label} ${visible}`}
              accessibilityState={{ selected: isSelected }}
              onPress={() => onSelect(option)}
              style={({ pressed }) => [
                styles.wheelOption,
                isSelected && { backgroundColor: theme.backgroundSelected },
                pressed && styles.pressed,
              ]}
            >
              <ThemedText type={isSelected ? 'smallBold' : 'small'} themeColor={isSelected ? 'primary' : 'text'}>
                {visible}
              </ThemedText>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  triggerRow: { flexDirection: 'row', gap: Spacing.one },
  field: {
    flex: 1,
    minHeight: MinTouchTarget,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  pressed: { opacity: 0.68 },
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.66)',
  },
  sheet: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    gap: Spacing.three,
    borderWidth: 1,
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.four,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  closeButton: {
    minHeight: MinTouchTarget,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.compact,
  },
  calendar: { gap: Spacing.two },
  monthHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthButton: {
    width: MinTouchTarget,
    height: MinTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: Radius.pill,
  },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  daySlot: { width: `${100 / 7}%`, minHeight: MinTouchTarget, alignItems: 'center', justifyContent: 'center' },
  dayButton: {
    width: MinTouchTarget,
    height: MinTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
  },
  wheels: { minHeight: 260, flexDirection: 'row', justifyContent: 'center', gap: Spacing.two },
  wheelColumn: { alignItems: 'center', gap: Spacing.one },
  wheel: { width: 88, height: 236, borderWidth: 1, borderRadius: Radius.md },
  wheelOption: { height: WHEEL_ROW_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  doneButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.compact,
  },
});

