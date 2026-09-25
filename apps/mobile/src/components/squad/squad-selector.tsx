import type { Squad } from '@campus-ball/shared/contract';
import { useState } from 'react';
import { router } from 'expo-router';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { SquadCrestMark } from '@/components/squad/squad-crest';
import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * **`joinOrStart` — owner 2026-09-25: "if I want to create a squad and I see Find, I wouldn't know
 * that Find would let me create a squad."** The Squad tab's header Find button is gone; joining and
 * starting a squad now live on this card, because it is where somebody looks when they are thinking
 * about *which* squad. With several squads the card opens the sheet, which ends in the same row; with
 * one it goes straight to `/squads`, so it is never a switcher with nothing to switch to (CV-79's
 * concern) — it always does something. Opt-in, so Manage, Create and the tour keep their own rules.
 */
export function SquadSelector({
  squads,
  selectedId,
  onSelect,
  prompt = 'Which squad do you want to view?',
  joinOrStart = false,
}: {
  squads: Squad[];
  selectedId: string | null;
  onSelect: (squadId: string) => void;
  prompt?: string;
  joinOrStart?: boolean;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const selected = squads.find((squad) => squad.id === selectedId) ?? squads[0];
  if (!selected) return null;

  const canChange = squads.length > 1;
  const goesToSquads = joinOrStart && !canChange;
  const actionable = canChange || goesToSquads;
  const memberLabel = squadMemberLabel(selected);

  return (
    <>
      <Pressable
        accessibilityRole={actionable ? 'button' : undefined}
        accessibilityState={canChange ? { expanded: open } : undefined}
        accessibilityLabel={canChange
          ? `${selected.name}, ${memberLabel}. Change squad.`
          : goesToSquads
            ? `${selected.name}, ${memberLabel}. Join or start another squad.`
            : `${selected.name}, ${memberLabel}`}
        disabled={!actionable}
        onPress={() => {
          if (goesToSquads) router.push('/squads' as never);
          else setOpen(true);
        }}
        style={({ pressed }) => [
          styles.trigger,
          { borderColor: theme.border, backgroundColor: theme.backgroundElement },
          pressed && styles.pressed,
        ]}>
        <SquadCrestMark name={selected.name} crest={selected.crest} size={40} />
        <View style={styles.copy}>
          {/*
            **Weight, not size — owner 2026-08-25: "a little bit more bold".** This is the squad
            name, the thing the whole screen is about, and it was rendering at `default`'s weight
            500, lighter than the section headings beneath it. `type="section"` would have carried
            the right weight and the wrong size; the selector is a control, not a heading, and
            enlarging it would push the member count and Change out of line.
          */}
          <ThemedText style={styles.squadName} numberOfLines={1}>{selected.name}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">{memberLabel}</ThemedText>
        </View>
        {canChange && <ThemedText type="smallBold" themeColor="primary">Change</ThemedText>}
        {goesToSquads && <ThemedText type="smallBold" themeColor="primary">Join or start</ThemedText>}
      </Pressable>

      <Modal
        animationType="fade"
        onRequestClose={() => setOpen(false)}
        presentationStyle="overFullScreen"
        transparent
        visible={open}>
        <View style={styles.overlay}>
          <View style={[styles.sheet, { backgroundColor: theme.background, borderColor: theme.border }]}>
            <View style={styles.sheetHeader}>
              <View style={styles.copy}>
                <ThemedText type="section">Choose squad</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">{prompt}</ThemedText>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close squad selector"
                onPress={() => setOpen(false)}
                style={({ pressed }) => [styles.close, { borderColor: theme.border }, pressed && styles.pressed]}>
                <ThemedText type="smallBold">Close</ThemedText>
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.options}>
              <View accessibilityRole="radiogroup" style={styles.options}>
                {squads.map((squad) => {
                  const isSelected = squad.id === selected.id;
                  const count = squadMemberLabel(squad);
                  return (
                    <Pressable
                      key={squad.id}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: isSelected }}
                      aria-checked={isSelected}
                      accessibilityLabel={`${squad.name}, ${count}`}
                      onPress={() => {
                        onSelect(squad.id);
                        setOpen(false);
                      }}
                      style={({ pressed }) => [
                        styles.option,
                        {
                          borderColor: isSelected ? theme.primary : theme.border,
                          backgroundColor: isSelected ? theme.backgroundSelected : theme.backgroundElement,
                        },
                        pressed && styles.pressed,
                      ]}>
                      <SquadCrestMark name={squad.name} crest={squad.crest} size={40} />
                      <View style={styles.copy}>
                        <ThemedText themeColor={isSelected ? 'primary' : 'text'}>{squad.name}</ThemedText>
                        <ThemedText type="small" themeColor="textSecondary">{count}</ThemedText>
                      </View>
                      {isSelected && <ThemedText type="smallBold" themeColor="primary">Selected</ThemedText>}
                    </Pressable>
                  );
                })}

                {/*
                  **CV-124. The last row in the sheet, and the app's first real way in.** `/squads`
                  — search, join, create — has existed and worked for weeks, and the only link to
                  it anywhere was the Done button on the leave-squad confirmation: you could reach
                  find-a-squad only by leaving a squad first. Its own docblock calls it "the
                  surface the product has been missing", which it still was, because nothing
                  pointed at it.

                  A row rather than a header button, because this list is already the place
                  somebody is looking when the squad they want is not on it. Not a radio: it
                  navigates rather than selecting, so it takes `button` and sits outside the
                  group's checked semantics.
                */}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Join or start a squad"
                  onPress={() => {
                    setOpen(false);
                    router.push('/squads' as never);
                  }}
                  style={({ pressed }) => [
                    styles.option,
                    styles.findRow,
                    { borderColor: theme.border },
                    pressed && styles.pressed,
                  ]}>
                  <View style={[styles.findGlyph, { borderColor: theme.primary }]}>
                    <ThemedText type="smallBold" themeColor="primary">+</ThemedText>
                  </View>
                  <View style={styles.copy}>
                    <ThemedText themeColor="primary">Join or start a squad</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">Search for one, or start your own</ThemedText>
                  </View>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

function squadMemberLabel(squad: Squad): string {
  return `${squad.memberCount} ${squad.memberCount === 1 ? 'member' : 'members'}`;
}

/** Reserved avatar slot: initials today, a squad image when the contract gains one. */

const styles = StyleSheet.create({
  squadName: { fontWeight: '800' },
  trigger: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
  },
  avatar: {
    width: 40,
    height: 40,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 20,
  },
  copy: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.7 },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.66)' },
  sheet: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '72%',
    alignSelf: 'center',
    gap: Spacing.three,
    borderWidth: 1,
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.four,
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  close: {
    minHeight: MinTouchTarget,
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.compact,
  },
  options: { gap: Spacing.one },
  // Dashed rather than solid so the row reads as "add one" instead of "one more squad you are in".
  findRow: { borderStyle: 'dashed' },
  findGlyph: {
    width: 40, height: 40, borderRadius: 20, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center',
  },
  option: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
  },
});
