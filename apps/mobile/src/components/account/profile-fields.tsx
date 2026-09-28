import { POSITION } from '@campus-ball/shared';
import { StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { ProfileForm, ProfileFormError } from '@/view-models/profile-edit';
import { SOCIAL_PLATFORM_OPTIONS, socialPlatformLabel } from '@/view-models/social-platform';

/**
 * The editable half of the Account screen — CB-31.
 *
 * A pure function of its props, like every other control in this app, because the mobile test
 * project has no renderer (CN-15). Every decision this screen makes — what changed, what is
 * invalid, what a position tap does — lives in `view-models/profile-edit.ts` where a test can
 * reach it. This file is fields and chips.
 *
 * **Errors are shown per field rather than as one line at the bottom.** A form with four
 * inputs and a single "invalid" message makes the reader guess which one, which is the same
 * complaint that produced the per-field validation in the first place.
 */
const ERROR_COPY: Record<ProfileFormError, string> = {
  display_name_too_short: 'A name needs 2–40 characters.',
  nickname_too_long: 'A nickname can be up to 24 characters, or leave it empty.',
  snap_handle_too_short: 'A Snap handle needs 2–40 characters, or leave it empty.',
  jersey_not_a_number: 'A shirt number is a whole number, like 9.',
  jersey_out_of_range: 'Shirt numbers run from 1 to 99.',
  too_many_positions: 'Pick a primary and a secondary — two at most.',
};

const POSITION_LABEL: Record<(typeof POSITION)[number], string> = {
  gk: 'GK',
  def: 'DEF',
  mid: 'MID',
  fwd: 'FWD',
};

/**
 * Named through a guarded destructure rather than `positions[0]!`. Section 2 forbids non-null
 * assertions, and the type checker is right to doubt an index — the guard is what proves the
 * element exists, so it should be the thing the code reads from.
 */
function positionSummary(positions: readonly (typeof POSITION)[number][]): string {
  const [primary, secondary] = positions;
  if (!primary) return 'None chosen';
  const tail = secondary ? ` · Secondary ${POSITION_LABEL[secondary]}` : '';
  return `Primary ${POSITION_LABEL[primary]}${tail}`;
}

export function ProfileFields({ form, errors, disabled = false, playerFields = true, onChange, onTogglePosition }: {
  form: ProfileForm;
  errors: readonly ProfileFormError[];
  disabled?: boolean;
  /** False in organising mode: nickname, shirt number and positions are a player's (owner, 2026-09-26). */
  playerFields?: boolean;
  onChange: (patch: Partial<ProfileForm>) => void;
  onTogglePosition: (position: (typeof POSITION)[number]) => void;
}) {
  const theme = useTheme();
  const fieldStyle = [
    styles.field,
    { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundElement },
  ];
  const errorFor = (error: ProfileFormError) =>
    errors.includes(error) ? <ThemedText type="caption" themeColor="warning">{ERROR_COPY[error]}</ThemedText> : null;

  return (
    <View style={styles.panel}>
      <ThemedText type="section">Your details</ThemedText>

      <View style={styles.field_group}>
        <ThemedText type="caption" themeColor="textSecondary">NAME</ThemedText>
        <TextInput
          accessibilityLabel="Your display name"
          autoCapitalize="words"
          value={form.displayName}
          onChangeText={(displayName) => onChange({ displayName })}
          editable={!disabled}
          style={fieldStyle}
        />
        {errorFor('display_name_too_short')}
      </View>

      {playerFields && <View style={styles.field_group}>
        <ThemedText type="caption" themeColor="textSecondary">NICKNAME / DISPLAY NAME</ThemedText>
        <TextInput
          accessibilityLabel="Your football nickname"
          autoCapitalize="words"
          value={form.nickname}
          onChangeText={(nickname) => onChange({ nickname })}
          placeholder="Optional"
          placeholderTextColor={theme.textSecondary}
          editable={!disabled}
          /**
           * **Shorter than the contract allows, on purpose — owner-reported 2026-08-26.**
           *
           * `updateProfileInput` accepts 24 characters and keeps doing so, because tightening the
           * *contract* would start refusing profile saves from anyone whose nickname is already
           * longer than the new limit — on a build that is under App Review. This limits what can
           * be typed from here instead, so new nicknames fit the back of a shirt while existing
           * long ones keep working and simply ellipsise on the jersey.
           *
           * 16 is what fits the name band at a size that still reads as printed lettering.
           */
          maxLength={16}
          style={fieldStyle}
        />
        <ThemedText type="small" themeColor="textSecondary">
          Shown on Home and in match lineups, and printed on your shirt. Your name is used when
          this is empty.
        </ThemedText>
        {errorFor('nickname_too_long')}
      </View>}

      <View style={styles.field_group}>
        <ThemedText type="caption" themeColor="textSecondary">SOCIAL HANDLE</ThemedText>
        {/* C3 (owner option 2): the handle names its platform. Snapchat first — most squads use it. */}
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Which app is this handle for?">
          {SOCIAL_PLATFORM_OPTIONS.map((option) => (
            <ActionButton
              key={option.value}
              label={option.label}
              tone={form.socialPlatform === option.value ? 'primary' : 'secondary'}
              accessibilityState={{ selected: form.socialPlatform === option.value }}
              disabled={disabled}
              onPress={() => onChange({ socialPlatform: option.value })}
            />
          ))}
        </View>
        <TextInput
          accessibilityLabel={`Your ${socialPlatformLabel(form.socialPlatform)} handle`}
          // Never auto-capitalised or auto-corrected: this is an identifier somebody else
          // types to find you, and a helpful capital is a different handle.
          autoCapitalize="none"
          autoCorrect={false}
          value={form.snapHandle}
          onChangeText={(snapHandle) => onChange({ snapHandle })}
          placeholder="Optional"
          placeholderTextColor={theme.textSecondary}
          editable={!disabled}
          style={fieldStyle}
        />
        {errorFor('snap_handle_too_short')}
      </View>

      {playerFields && <View style={styles.field_group}>
        <ThemedText type="caption" themeColor="textSecondary">SHIRT NUMBER</ThemedText>
        <TextInput
          accessibilityLabel="Your shirt number"
          keyboardType="number-pad"
          value={form.jerseyNo}
          onChangeText={(jerseyNo) => onChange({ jerseyNo })}
          placeholder="Optional"
          placeholderTextColor={theme.textSecondary}
          editable={!disabled}
          style={fieldStyle}
        />
        {errorFor('jersey_not_a_number')}
        {errorFor('jersey_out_of_range')}
      </View>}

      {playerFields && <View style={styles.field_group}>
        <ThemedText type="caption" themeColor="textSecondary">POSITIONS</ThemedText>
        {/* Order is meaningful — the first chosen is the primary — so the selected list is
            stated rather than left to be inferred from which chips look pressed. */}
        <ThemedText type="caption" themeColor="textSecondary">{positionSummary(form.positions)}</ThemedText>
        <View style={styles.chips}>
          {POSITION.map((position) => (
            <ActionButton
              key={position}
              label={POSITION_LABEL[position]}
              tone={form.positions.includes(position) ? 'primary' : 'secondary'}
              // Announced, not only coloured — F-2 rejected a control whose state was
              // distinguishable by colour alone, and this is four of them in a row.
              accessibilityState={{ selected: form.positions.includes(position) }}
              disabled={disabled}
              onPress={() => onTogglePosition(position)}
            />
          ))}
        </View>
        {errorFor('too_many_positions')}
      </View>}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: Spacing.three },
  field_group: { gap: Spacing.one },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  field: {
    minHeight: MinTouchTarget,
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: Spacing.two,
  },
});
