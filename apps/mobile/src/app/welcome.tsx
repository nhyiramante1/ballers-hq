import { APP_NAME } from '@campus-ball/shared/config';
import type { AppMode } from '@campus-ball/shared/contract';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Screen } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { useTheme } from '@/hooks/use-theme';
import { useAppMode } from '@/providers/app-mode-provider';
import {
  DEFAULT_ROLE,
  isCompactRoleCard,
  ROLE_OPTIONS,
  ROLE_SWITCH_PATH,
  roleChoiceContinueLabel,
  roleChoiceDestination,
  type RoleOption,
} from '@/view-models/role-choice';

/**
 * **"How will you use Calvin Ballers?" — the first screen after sign-in (owner, 2026-09-26).**
 *
 * Two cards and one button. **Playing starts selected** (`DEFAULT_ROLE`, owner 2026-09-26): most
 * people are here to play, so for them the screen is one tap. The player card carries a drawing of a
 * match you are in; the organiser card is compact, still one tap away. The footnote shows where the
 * answer lives afterwards — the owner asked for the switch to be *shown*, not just mentioned.
 * Picking a card only selects it; the button commits, so a stray tap cannot set somebody's mode.
 *
 * **The server's answer is the one that counts.** Navigation waits for `updateProfile` to return:
 * the mode decides which notifications reach the phone, and an optimistic "done" that the server
 * then refused would be a promise the app did not keep (the same rule as Account → Mode).
 */
export default function WelcomeScreen() {
  const api = useMatchApi();
  const theme = useTheme();
  const { setAppMode } = useAppMode();
  const [selected, setSelected] = useState<AppMode | null>(DEFAULT_ROLE);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    if (!selected || saving) return;
    setSaving(true);
    setError(null);
    try {
      const profile = await api.updateProfile({ appMode: selected });
      setAppMode(profile.appMode ?? selected);
      router.replace(roleChoiceDestination(profile.onboardingVersion));
    } catch {
      setError('That didn’t save. Check your connection and try again.');
      setSaving(false);
    }
  }

  return (
    <Screen contentStyle={styles.content}>
      <View style={styles.header}>
        <ThemedText type="label" themeColor="textSecondary">{APP_NAME.toUpperCase()}</ThemedText>
        <ThemedText type="title" accessibilityRole="header">How will you use {APP_NAME}?</ThemedText>
        <ThemedText themeColor="textSecondary">
          Pick one to start. You can change it any time.
        </ThemedText>
      </View>

      <View accessibilityRole="radiogroup" style={styles.options}>
        {ROLE_OPTIONS.map((option) => (
          <RoleCard
            key={option.mode}
            option={option}
            selected={selected === option.mode}
            compact={isCompactRoleCard(option.mode)}
            disabled={saving}
            onSelect={() => setSelected(option.mode)}
          />
        ))}
      </View>

      <View
        accessible
        accessibilityLabel={`To change it later, go to ${ROLE_SWITCH_PATH.join(', then ')}.`}
        style={styles.crumbs}>
        <ThemedText type="small" themeColor="textSecondary">Change it later:</ThemedText>
        {ROLE_SWITCH_PATH.map((step, index) => (
          <View key={step} style={styles.crumbRow}>
            {index > 0 && <ThemedText type="small" themeColor="textSecondary">›</ThemedText>}
            <View style={[styles.crumb, { backgroundColor: theme.backgroundSelected, borderColor: theme.border }]}>
              <ThemedText type="smallBold">{step}</ThemedText>
            </View>
          </View>
        ))}
      </View>

      {error && <ThemedText accessibilityRole="alert" themeColor="danger">{error}</ThemedText>}

      <ActionButton
        label={roleChoiceContinueLabel(selected, saving)}
        disabled={!selected || saving}
        onPress={() => { void confirm(); }}
      />
    </Screen>
  );
}

function RoleCard({
  option,
  selected,
  compact,
  disabled,
  onSelect,
}: {
  option: RoleOption;
  selected: boolean;
  compact: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled }}
      aria-checked={selected}
      accessibilityLabel={`${option.title}. ${option.body}`}
      disabled={disabled}
      onPress={onSelect}
      style={({ pressed }) => [
        styles.card,
        compact && styles.cardCompact,
        {
          backgroundColor: selected ? theme.backgroundSelected : theme.backgroundElement,
          borderColor: selected ? theme.primary : theme.border,
        },
        pressed && styles.pressed,
      ]}>
      <View style={styles.cardTop}>
        <View style={styles.cardCopy}>
          <ThemedText type="section">{option.title}</ThemedText>
          <ThemedText themeColor="textSecondary">{option.body}</ThemedText>
        </View>
        <View style={[styles.radio, { borderColor: selected ? theme.primary : theme.border }]}>
          {selected && <View style={[styles.radioDot, { backgroundColor: theme.primary }]} />}
        </View>
      </View>
      {!compact && (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[styles.art, { backgroundColor: theme.background, borderColor: theme.border }]}>
          {option.mode === 'organizing' ? <OrganiseArt /> : <PlayArt />}
        </View>
      )}
    </Pressable>
  );
}

/** A match you are in: the one thing a player does, drawn from the Home card's own parts. */
function PlayArt() {
  const theme = useTheme();
  return (
    <View style={styles.artRow}>
      <View style={styles.artCopy}>
        <ThemedText type="smallBold">Thu · 7:00 pm · Phi Chi Field</ThemedText>
        <View style={styles.faces}>
          {['J', 'A', 'M', 'S'].map((initials, index) => (
            <View
              key={initials}
              style={[
                styles.face,
                { backgroundColor: theme.backgroundSelected, borderColor: theme.background, marginLeft: index === 0 ? 0 : -8 },
              ]}>
              <ThemedText type="small" style={styles.faceText}>{initials}</ThemedText>
            </View>
          ))}
          <ThemedText type="small" themeColor="textSecondary" style={styles.facesCount}>12 of 14 in</ThemedText>
        </View>
      </View>
      <View style={[styles.inPill, { backgroundColor: theme.primary }]}>
        <ThemedText type="smallBold" style={{ color: theme.onPrimary }}>You’re in ✓</ThemedText>
      </View>
    </View>
  );
}

const ART_TABLE = [
  { position: 1, squad: 'Riverside FC', points: 7 },
  { position: 2, squad: 'Monday 5v5', points: 6 },
] as const;

/** A league table: what an organiser ends up running, and the clearest picture of "between squads". */
function OrganiseArt() {
  const theme = useTheme();
  return (
    <View style={styles.artStack}>
      <View style={styles.tableRow}>
        <ThemedText type="small" themeColor="textSecondary" style={styles.tablePos}>#</ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.tableSquad}>League</ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.tablePts}>Pts</ThemedText>
      </View>
      {ART_TABLE.map((row) => (
        <View key={row.squad} style={[styles.tableRow, { borderTopColor: theme.divider }, styles.tableRule]}>
          <ThemedText type="smallBold" style={styles.tablePos}>{row.position}</ThemedText>
          <ThemedText type="small" style={styles.tableSquad}>{row.squad}</ThemedText>
          <ThemedText
            type="smallBold"
            style={[styles.tablePts, row.position === 1 && { color: theme.primary }]}>
            {row.points}
          </ThemedText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: Spacing.three, paddingTop: Spacing.three },
  header: { gap: Spacing.one },
  options: { gap: Spacing.three },
  card: {
    gap: Spacing.compact,
    padding: Spacing.three,
    borderWidth: 2,
    borderRadius: Radius.lg,
  },
  cardCompact: { paddingVertical: Spacing.compact, borderWidth: 1 },
  pressed: { opacity: 0.85 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.three },
  cardCopy: { flex: 1, gap: Spacing.half },
  radio: {
    width: 24,
    height: 24,
    borderRadius: Radius.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 12, height: 12, borderRadius: Radius.pill },
  art: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.compact,
    paddingVertical: Spacing.two,
  },
  artStack: { gap: Spacing.one },
  artRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  artCopy: { flex: 1, gap: Spacing.one },
  inPill: { borderRadius: Radius.pill, paddingHorizontal: Spacing.two, paddingVertical: Spacing.half },
  faces: { flexDirection: 'row', alignItems: 'center' },
  facesCount: { marginLeft: Spacing.two },
  face: {
    width: 24,
    height: 24,
    borderRadius: Radius.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  faceText: { fontSize: 11, lineHeight: 13, fontWeight: 700 },
  tableRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  tableRule: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.one },
  tablePos: { width: 16 },
  tableSquad: { flex: 1 },
  tablePts: { width: 28, textAlign: 'right' },
  crumbs: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.one },
  crumbRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  crumb: {
    borderWidth: 1,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
  },
});
