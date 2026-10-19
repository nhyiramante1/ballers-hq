import { StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { AddPlayerAvailability } from '@campus-ball/shared/match-rules';
import type { PlayerSummary } from '@campus-ball/shared/contract';

/**
 * The host writes down somebody who is not on the app.
 *
 * **Why this control exists at all.** The only other route for an app-less player is the
 * public poster, whose Snap handle is mandatory and whose guest does not count toward the
 * threshold until approved. So a person certainly coming, with no app and no Snapchat, was
 * uncountable — and a match failing to lock because real attendees could not be counted is
 * the failure this whole product exists to prevent.
 *
 * **A pure function of its props**, like `RsvpControl` beside it, because the mobile test
 * project cannot render a component at all (CN-15): `react-native-safe-area-context` breaks
 * the vitest setup, `Screen` imports it, and every screen imports `Screen`. So the decision
 * lives in `addPlayerAvailability` where it is tested and bound to the server rule, and this
 * file holds only presentation. The open/closed state is owned by the screen for the same
 * reason the hand-off state is.
 *
 * **Collapsed until asked for.** A permanently visible text field in the middle of a roster
 * reads as something you are expected to fill in, and most of the time the host is not
 * adding anybody. F-2 established that a disabled control reads as broken here; an
 * unprompted empty field is the same mistake in a quieter register.
 */
export function AddPlayerControl({
  availability,
  open,
  name,
  disabled,
  onOpen,
  onCancel,
  onChangeName,
  onSubmit,
  members = [],
  onAddMember,
  afterFullTime = false,
}: {
  /** `null` hides the control entirely — not the host, or the match is closed. */
  availability: AddPlayerAvailability | null;
  open: boolean;
  name: string;
  disabled: boolean;
  onOpen: () => void;
  onCancel: () => void;
  onChangeName: (value: string) => void;
  onSubmit: () => void;
  members?: readonly PlayerSummary[];
  onAddMember?: (userId: string) => void;
  /** After full time the people added played; before it they are joining the game (owner, 2026-10-19). */
  afterFullTime?: boolean;
}) {
  const theme = useTheme();
  if (!availability) return null;

  // Mirrors `addPlayerInput`'s `min(2)` rather than inventing a second rule. The server
  // would reject a shorter name with `validation_failed`, which is a worse way to learn it.
  const tooShort = name.trim().length < 2;

  if (!open) {
    return (
      <ActionButton label={afterFullTime ? 'Add someone who played' : 'Add someone to this game'} tone="secondary" disabled={disabled} onPress={onOpen} />
    );
  }

  return (
    <View style={styles.panel}>
      <TextInput
        accessibilityLabel="Name of the player to add"
        autoCapitalize="words"
        autoFocus
        value={name}
        onChangeText={onChangeName}
        placeholder="Search squad members or enter a guest name"
        placeholderTextColor={theme.textSecondary}
        editable={!disabled}
        style={[styles.field, { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundElement }]}
      />
      {onAddMember && name.trim().length > 0 && members.filter(member =>
        member.displayName.toLocaleLowerCase().includes(name.trim().toLocaleLowerCase()),
      ).slice(0, 10).map(member => (
        <ActionButton key={member.id} label={`Add ${member.displayName} from squad`} tone="secondary" disabled={disabled} onPress={() => onAddMember(member.id)} />
      ))}
      {/**
        * Said before the tap, not after. `decideAddPlayer` waitlists rather than refusing
        * when the match is at its cap, so the add still succeeds — but a host who writes
        * somebody down and is not told they are behind the cap has been misled by silence,
        * and will tell that person they are in.
        */}
      {availability.willWaitlist && (
        <ThemedText type="caption" themeColor="warning">
          This match is at its cap, so they go on the waitlist and move up automatically when
          somebody drops.
        </ThemedText>
      )}
      {availability.willBench && (
        <ThemedText type="caption" themeColor="textSecondary">
          They&apos;re in · on the bench. The earliest confirmed players fill the pitch first.
        </ThemedText>
      )}
      <ThemedText type="caption" themeColor="textSecondary">
        Choose a squad member so they can rate and be rated, or add a guest below. After kickoff, adding someone records their arrival now.
      </ThemedText>
      <ActionButton
        label={disabled ? 'Adding…' : 'Add as guest'}
        disabled={disabled || tooShort}
        onPress={onSubmit}
      />
      {/* A door as well as a trigger, matching the call-it-off confirmation: this is a state
          the screen enters, so leaving it must not require leaving the screen. */}
      <ActionButton label="Never mind" tone="secondary" disabled={disabled} onPress={onCancel} />
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: Spacing.two },
  field: {
    minHeight: MinTouchTarget,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.compact,
    fontSize: 16,
  },
});
