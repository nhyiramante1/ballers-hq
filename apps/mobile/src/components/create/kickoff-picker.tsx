import { LOCALE } from '@campus-ball/shared/config';
import { zonedParts } from '@campus-ball/shared/time';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { KickoffParts } from '@/view-models/match';

import { kickoffDateLabel, kickoffTimeLabel } from './kickoff-picker-labels';
import {
  addCalendarDays,
  calendarGrid,
  compareCalendarDays,
  minuteOptions,
  shiftCalendarMonth,
  twelveHourTime,
  twentyFourHourTime,
  type CalendarDay,
  type CalendarMonth,
  type Period,
} from './kickoff-picker-model';
import type { KickoffPickerProps } from './kickoff-picker-props';

type Tab = 'date' | 'time';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;
const HOURS = Array.from({ length: 12 }, (_, index) => index + 1);
const PERIODS: Period[] = ['AM', 'PM'];
const QUICK_DAYS = 14;
/** Both tabs share one height, so switching between them never makes the sheet jump. */
const PANE_HEIGHT = 424;
const ROW = 44;
const VISIBLE_ROWS = 7;
const NATIVE_DRIVER = Platform.OS !== 'web';

/**
 * The kickoff picker — one implementation on every platform, built from React Native views.
 *
 * **Why not the system picker.** The SwiftUI date picker came from `@expo/ui`, which links
 * WidgetKit into the main executable, and build 18 was rejected under Guideline 4.4 (widgets)
 * for an app that has none. Owner, 2026-09-21: build our own and judge it by eye; if it is a big
 * step down, go back to the native one and take that round with Apple instead.
 *
 * **The shape.** Two fields, date and time, that open one sheet. The sheet's tabs repeat the
 * two fields, so what you are changing and what you already have stay in view together. Picking
 * a day moves you on to the time, because that is the next thing you set. Changes apply as you
 * make them — like the system control — and Done only closes.
 *
 * **Dates:** a two-week strip first, since a pickup kickoff is nearly always this week or next,
 * then the month for anything further. Days before today in the squad's zone cannot be chosen.
 *
 * **Times:** snapping wheels in the system's rhythm — hour, minute in fives, AM/PM — over a
 * shared selection band.
 *
 * **Values stay wall-clock parts end to end.** Calendar arithmetic runs on `Date.UTC` only to
 * lay out days; nothing becomes an instant in the phone's zone, so travel and device DST cannot
 * change what the form submits. A time the squad's zone skips is still refused at submit by
 * `kickoffIsoFromParts`, with the screen's own message.
 */
export function KickoffPicker({ value, onChange, timeZone }: KickoffPickerProps) {
  const theme = useTheme();
  const [open, setOpen] = useState<Tab | null>(null);
  const [tab, setTab] = useState<Tab>('date');

  function show(next: Tab) {
    setTab(next);
    setOpen(next);
  }

  return (
    <>
      <View style={styles.triggerRow}>
        <FieldButton
          label="Date"
          value={kickoffDateLabel(value)}
          active={open === 'date'}
          accessibilityLabel={`Kickoff date, ${kickoffDateLabel(value)}`}
          accessibilityHint="Opens the kickoff picker on the calendar"
          onPress={() => show('date')}
        />
        <FieldButton
          label="Time"
          value={kickoffTimeLabel(value)}
          active={open === 'time'}
          accessibilityLabel={`Kickoff time, ${kickoffTimeLabel(value)}`}
          accessibilityHint="Opens the kickoff picker on the time"
          onPress={() => show('time')}
        />
      </View>

      <PickerSheet visible={open !== null} onClose={() => setOpen(null)}>
        <View style={styles.header}>
          <ThemedText type="section" accessibilityRole="header">Kickoff</ThemedText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Done"
            onPress={() => setOpen(null)}
            hitSlop={8}
            style={({ pressed }) => [styles.done, { backgroundColor: theme.primary }, pressed && styles.pressed]}>
            <ThemedText type="smallBold" style={{ color: theme.onPrimary }}>Done</ThemedText>
          </Pressable>
        </View>

        <View accessibilityRole="tablist" style={styles.triggerRow}>
          <FieldButton
            label="Date"
            value={kickoffDateLabel(value)}
            active={tab === 'date'}
            accessibilityRole="tab"
            accessibilityLabel={`Date, ${kickoffDateLabel(value)}`}
            onPress={() => setTab('date')}
          />
          <FieldButton
            label="Time"
            value={kickoffTimeLabel(value)}
            active={tab === 'time'}
            accessibilityRole="tab"
            accessibilityLabel={`Time, ${kickoffTimeLabel(value)}`}
            onPress={() => setTab('time')}
          />
        </View>

        {tab === 'date' ? (
          <DatePane
            value={value}
            timeZone={timeZone}
            onPick={(day) => {
              onChange({ ...value, ...day });
              setTimeout(() => setTab('time'), 180);
            }}
          />
        ) : (
          <TimePane value={value} onChange={onChange} />
        )}
      </PickerSheet>
    </>
  );
}

function FieldButton({
  label,
  value,
  active,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  accessibilityRole = 'button',
}: {
  label: string;
  value: string;
  active: boolean;
  onPress: () => void;
  accessibilityLabel: string;
  accessibilityHint?: string;
  accessibilityRole?: 'button' | 'tab';
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={accessibilityRole === 'tab' ? { selected: active } : { expanded: active }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.field,
        {
          borderColor: active ? theme.primary : theme.border,
          backgroundColor: active ? `${theme.primary}1f` : theme.backgroundElement,
        },
        pressed && styles.pressed,
      ]}>
      <ThemedText type="caption" themeColor={active ? 'primary' : 'textSecondary'}>{label}</ThemedText>
      <ThemedText type="smallBold" numberOfLines={1}>{value}</ThemedText>
    </Pressable>
  );
}

/** A bottom sheet: the backdrop fades, the sheet rises. Tapping outside closes, like Done. */
function PickerSheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const rise = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;
    rise.setValue(0);
    Animated.spring(rise, { toValue: 1, useNativeDriver: NATIVE_DRIVER, damping: 22, stiffness: 240, mass: 0.8 }).start();
  }, [visible, rise]);

  return (
    <Modal animationType="fade" transparent visible={visible} onRequestClose={onClose} presentationStyle="overFullScreen">
      <View style={styles.overlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close kickoff picker" onPress={onClose} style={StyleSheet.absoluteFill} />
        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            {
              backgroundColor: theme.background,
              borderColor: theme.border,
              paddingBottom: Math.max(insets.bottom, Spacing.three) + Spacing.two,
              transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [60, 0] }) }],
            },
          ]}>
          <View style={[styles.grabber, { backgroundColor: theme.border }]} />
          {children}
        </Animated.View>
      </View>
    </Modal>
  );
}

function monthLabel({ year, month }: CalendarMonth): string {
  return new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(year, month - 1, 1)));
}

function dayFormat(day: CalendarDay, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(LOCALE, { ...options, timeZone: 'UTC' })
    .format(new Date(Date.UTC(day.year, day.month - 1, day.day)));
}

function DatePane({ value, timeZone, onPick }: { value: KickoffParts; timeZone: string; onPick: (day: CalendarDay) => void }) {
  const theme = useTheme();
  const today = useMemo<CalendarDay>(() => {
    const now = zonedParts(new Date(), timeZone);
    return { year: now.year, month: now.month, day: now.day };
  }, [timeZone]);
  const [calendar, setCalendar] = useState<CalendarMonth>({ year: value.year, month: value.month });
  const quickDays = useMemo(() => Array.from({ length: QUICK_DAYS }, (_, index) => addCalendarDays(today, index)), [today]);
  const earliestMonth = compareCalendarDays({ ...calendar, day: 1 }, { ...today, day: 1 }) <= 0;

  function pick(day: CalendarDay) {
    setCalendar({ year: day.year, month: day.month });
    onPick(day);
  }

  return (
    <View style={styles.pane}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.strip}>
        {quickDays.map((day, index) => {
          const selected = compareCalendarDays(day, value) === 0;
          const top = index === 0 ? 'Today' : index === 1 ? 'Tmrw' : dayFormat(day, { weekday: 'short' });
          return (
            <Pressable
              key={`${day.month}-${day.day}`}
              accessibilityRole="button"
              accessibilityLabel={dayFormat(day, { weekday: 'long', month: 'long', day: 'numeric' })}
              accessibilityState={{ selected }}
              onPress={() => pick(day)}
              style={({ pressed }) => [
                styles.chip,
                selected
                  ? { backgroundColor: theme.primary, borderColor: theme.primary }
                  : { backgroundColor: theme.backgroundElement, borderColor: theme.border },
                pressed && styles.pressed,
              ]}>
              <ThemedText type="caption" style={{ color: selected ? theme.onPrimary : theme.textSecondary }}>{top}</ThemedText>
              <ThemedText style={[styles.chipDay, { color: selected ? theme.onPrimary : theme.text }]}>{day.day}</ThemedText>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={[styles.calendarCard, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
        <View style={styles.monthHeader}>
          <ThemedText type="smallBold" accessibilityRole="header">{monthLabel(calendar)}</ThemedText>
          <View style={styles.monthButtons}>
            <MonthButton label="Previous month" glyph="‹" disabled={earliestMonth} onPress={() => setCalendar(shiftCalendarMonth(calendar, -1))} />
            <MonthButton label="Next month" glyph="›" onPress={() => setCalendar(shiftCalendarMonth(calendar, 1))} />
          </View>
        </View>

        <View style={styles.grid}>
          {WEEKDAYS.map((weekday, index) => (
            <View key={`${weekday}-${index}`} style={styles.weekday}>
              <ThemedText type="caption" themeColor="textSecondary" importantForAccessibility="no">{weekday}</ThemedText>
            </View>
          ))}
          {calendarGrid(calendar).map((dayNumber, index) => {
            if (dayNumber === null) return <View key={index} style={styles.daySlot} />;
            const day = { ...calendar, day: dayNumber };
            const selected = compareCalendarDays(day, value) === 0;
            const isToday = compareCalendarDays(day, today) === 0;
            const past = compareCalendarDays(day, today) < 0;
            return (
              <View key={index} style={styles.daySlot}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={dayFormat(day, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
                  accessibilityState={{ selected, disabled: past }}
                  disabled={past}
                  onPress={() => pick(day)}
                  style={({ pressed }) => [
                    styles.dayButton,
                    selected && { backgroundColor: theme.primary },
                    !selected && isToday && { borderWidth: 1.5, borderColor: theme.primary },
                    pressed && styles.pressed,
                  ]}>
                  <ThemedText
                    type={selected || isToday ? 'smallBold' : 'small'}
                    style={{
                      color: selected ? theme.onPrimary : isToday ? theme.primary : theme.text,
                      opacity: past ? 0.3 : 1,
                    }}>
                    {dayNumber}
                  </ThemedText>
                </Pressable>
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}

function MonthButton({ label, glyph, disabled, onPress }: { label: string; glyph: string; disabled?: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.monthButton, pressed && styles.pressed, disabled && styles.disabled]}>
      <ThemedText style={[styles.monthGlyph, { color: theme.primary }]}>{glyph}</ThemedText>
    </Pressable>
  );
}

function TimePane({ value, onChange }: { value: KickoffParts; onChange: (next: KickoffParts) => void }) {
  const theme = useTheme();
  const visible = twelveHourTime(value.hour);
  const minutes = useMemo(() => minuteOptions(value.minute), [value.minute]);

  function set(next: { hour?: number; minute?: number; period?: Period }) {
    const hour = next.hour ?? visible.hour;
    const period = next.period ?? visible.period;
    onChange({ ...value, hour: twentyFourHourTime(hour, period), minute: next.minute ?? value.minute });
  }

  return (
    <View style={styles.timePane}>
      <View style={styles.wheels}>
        <View
          pointerEvents="none"
          style={[styles.band, { backgroundColor: theme.backgroundSelected, borderColor: theme.border }]}
        />
        <Wheel label="Hour" options={HOURS} selected={visible.hour} format={String} onSelect={(hour) => set({ hour })} />
        <ThemedText style={styles.colon} importantForAccessibility="no">:</ThemedText>
        <Wheel
          label="Minute"
          options={minutes}
          selected={value.minute}
          format={(minute) => String(minute).padStart(2, '0')}
          onSelect={(minute) => set({ minute })}
        />
        <Wheel label="AM or PM" options={PERIODS} selected={visible.period} format={String} onSelect={(period) => set({ period })} />
      </View>
    </View>
  );
}

/**
 * A snapping wheel. Rows fade with distance from the band, the way the system wheel does.
 *
 * Settling is by momentum end on native and by a short scroll-idle timer on web, which has no
 * momentum events and no reliable snap. A row can also be tapped, and the wheel is one
 * adjustable element to VoiceOver: swipe up or down to change it.
 */
function Wheel<T extends number | string>({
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
  const scroll = useRef<ScrollView>(null);
  const selectedIndex = Math.max(0, options.indexOf(selected));
  const offset = useRef(new Animated.Value(selectedIndex * ROW)).current;
  const settled = useRef(selectedIndex);
  const idle = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (selectedIndex === settled.current) return;
    settled.current = selectedIndex;
    scroll.current?.scrollTo({ y: selectedIndex * ROW, animated: true });
  }, [selectedIndex]);

  useEffect(() => () => { if (idle.current) clearTimeout(idle.current); }, []);

  function settle(y: number) {
    const index = Math.min(options.length - 1, Math.max(0, Math.round(y / ROW)));
    if (Math.abs(y - index * ROW) > 1) scroll.current?.scrollTo({ y: index * ROW, animated: true });
    if (index !== settled.current) {
      settled.current = index;
      onSelect(options[index]);
    }
  }

  function choose(index: number) {
    scroll.current?.scrollTo({ y: index * ROW, animated: true });
    if (index !== settled.current) {
      settled.current = index;
      onSelect(options[index]);
    }
  }

  const onScroll = Animated.event([{ nativeEvent: { contentOffset: { y: offset } } }], {
    useNativeDriver: NATIVE_DRIVER,
    listener: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (Platform.OS !== 'web') return;
      const y = event.nativeEvent.contentOffset.y;
      if (idle.current) clearTimeout(idle.current);
      idle.current = setTimeout(() => settle(y), 140);
    },
  });

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: format(selected) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) => {
        const step = event.nativeEvent.actionName === 'increment' ? 1 : -1;
        const next = Math.min(options.length - 1, Math.max(0, selectedIndex + step));
        if (next !== selectedIndex) choose(next);
      }}
      style={styles.wheel}>
      <Animated.ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        contentOffset={{ x: 0, y: selectedIndex * ROW }}
        onLayout={() => scroll.current?.scrollTo({ y: settled.current * ROW, animated: false })}
        onScroll={onScroll}
        scrollEventThrottle={16}
        snapToInterval={ROW}
        decelerationRate="fast"
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled
        onMomentumScrollEnd={(event) => settle(event.nativeEvent.contentOffset.y)}
        onScrollEndDrag={(event) => {
          const velocity = event.nativeEvent.velocity?.y ?? 0;
          if (Platform.OS !== 'web' && Math.abs(velocity) < 0.05) settle(event.nativeEvent.contentOffset.y);
        }}
        contentContainerStyle={styles.wheelContent}>
        {options.map((option, index) => {
          const input = [-3, -2, -1, 0, 1, 2, 3].map((step) => (index + step) * ROW);
          const opacity = offset.interpolate({ inputRange: input, outputRange: [0.12, 0.28, 0.55, 1, 0.55, 0.28, 0.12], extrapolate: 'clamp' });
          const scale = offset.interpolate({ inputRange: input, outputRange: [0.82, 0.88, 0.94, 1, 0.94, 0.88, 0.82], extrapolate: 'clamp' });
          return (
            <Pressable key={String(option)} onPress={() => choose(index)} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              <Animated.View style={[styles.wheelRow, { opacity, transform: [{ scale }] }]}>
                <ThemedText style={styles.wheelText}>{format(option)}</ThemedText>
              </Animated.View>
            </Pressable>
          );
        })}
      </Animated.ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  triggerRow: { flexDirection: 'row', gap: Spacing.two },
  field: {
    flex: 1,
    minHeight: 56,
    justifyContent: 'center',
    gap: 2,
    borderWidth: 1.5,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.compact,
    paddingVertical: Spacing.two,
  },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.3 },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.55)' },
  sheet: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    gap: Spacing.three,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
  },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  done: { minHeight: 36, justifyContent: 'center', borderRadius: Radius.pill, paddingHorizontal: Spacing.three },
  pane: { gap: Spacing.compact, height: PANE_HEIGHT },
  timePane: { height: PANE_HEIGHT, justifyContent: 'center' },
  strip: { gap: Spacing.two, paddingRight: Spacing.two },
  chip: { width: 54, alignItems: 'center', gap: 2, borderWidth: 1, borderRadius: Radius.md, paddingVertical: Spacing.two },
  chipDay: { fontSize: 20, lineHeight: 24, fontWeight: '800' },
  calendarCard: { borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.two, gap: Spacing.one },
  monthHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: Spacing.two },
  monthButtons: { flexDirection: 'row' },
  monthButton: { width: MinTouchTarget, height: MinTouchTarget, alignItems: 'center', justifyContent: 'center' },
  monthGlyph: { fontSize: 28, lineHeight: 30, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  weekday: { width: `${100 / 7}%`, height: 24, alignItems: 'center', justifyContent: 'center' },
  daySlot: { width: `${100 / 7}%`, height: 42, alignItems: 'center', justifyContent: 'center' },
  dayButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19 },
  wheels: {
    height: ROW * VISIBLE_ROWS,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.one,
  },
  band: { position: 'absolute', left: 0, right: 0, top: ROW * 3, height: ROW, borderRadius: Radius.md, borderWidth: 1 },
  colon: { fontSize: 24, lineHeight: 28, fontWeight: '800', marginHorizontal: -Spacing.one },
  wheel: { width: 76, height: ROW * VISIBLE_ROWS },
  wheelContent: { paddingVertical: ROW * 3 },
  wheelRow: { height: ROW, alignItems: 'center', justifyContent: 'center' },
  wheelText: { fontSize: 22, lineHeight: 28, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
