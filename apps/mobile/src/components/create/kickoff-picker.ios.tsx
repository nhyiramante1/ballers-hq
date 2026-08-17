import { DatePicker, Host } from '@expo/ui/swift-ui';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

import { kickoffDateLabel, kickoffTimeLabel } from './kickoff-picker-labels';
import {
  isRepresentableOnDevice,
  localDateToParts,
  partsToLocalDate,
  type KickoffPickerProps,
} from './kickoff-picker-props';

/**
 * The iOS kickoff picker — CV-50.
 *
 * **Controlled**: SwiftUI's `DatePicker` takes `selection` and reports `onDateChange`, so the
 * screen owns the value. Android's is dialog-based and reports differently, which is why these
 * are separate files rather than one component carrying both shapes and both sets of state.
 *
 * **Compact, opening on tap** — the owner's choice, recorded on the board. Inline wheels are
 * taller than the rest of the create form put together.
 *
 * ## When the device cannot show the chosen time
 *
 * A wall time valid at the pitch can be missing where the host is standing — `2026-03-29
 * 02:30` does not exist under `Europe/Berlin`, though Detroit has it. A SwiftUI picker must be
 * seeded with a real device instant, and for such a value there is none.
 *
 * **So the control is not rendered until the host chooses again.** The exact parts are shown
 * as text and the field says why. The rejected alternative was seeding midday and documenting
 * it — which displayed one kickoff while the form submitted another, and with Android seeding
 * differently again gave three answers to one question. **A named substitution is still a
 * substitution.** This shows the truth and asks.
 *
 * Reaching this state needs travel between opening the form and looking at it, which is rare —
 * and rare silent wrongness is exactly the kind this project has spent the week paying for.
 */
export function KickoffPicker({ value, onChange }: KickoffPickerProps) {
  const theme = useTheme();
  const [reselecting, setReselecting] = useState(false);
  const showable = isRepresentableOnDevice(value);

  if (!showable && !reselecting) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Kickoff ${kickoffDateLabel(value)} at ${kickoffTimeLabel(value)}. Your phone cannot show this time. Tap to choose again.`}
        onPress={() => setReselecting(true)}
        style={[styles.explain, { borderColor: theme.border }]}
      >
        <ThemedText>{`${kickoffDateLabel(value)} · ${kickoffTimeLabel(value)}`}</ThemedText>
        <ThemedText type="caption" themeColor="warning">
          Your phone&apos;s clock skips this time. Tap to choose again.
        </ThemedText>
      </Pressable>
    );
  }

  // Safe by construction: either the parts are representable, or the host has asked to
  // reselect and is being offered a real instant to move away from.
  const carrier = showable
    ? partsToLocalDate(value)
    : new Date(value.year, value.month - 1, value.day, 12, 0, 0, 0);

  return (
    <View style={styles.row}>
      <Host matchContents>
        <DatePicker
          selection={carrier}
          displayedComponents={['date']}
          onDateChange={(next) => { onChange(localDateToParts(next)); setReselecting(false); }}
        />
      </Host>
      <Host matchContents>
        <DatePicker
          selection={carrier}
          displayedComponents={['hourAndMinute']}
          onDateChange={(next) => { onChange(localDateToParts(next)); setReselecting(false); }}
        />
      </Host>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  explain: { borderWidth: 1, borderRadius: 10, padding: 12, gap: 4 },
});
