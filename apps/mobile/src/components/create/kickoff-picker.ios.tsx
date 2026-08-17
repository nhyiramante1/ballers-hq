import { DatePicker, Host } from '@expo/ui/swift-ui';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

import { kickoffDisplay } from './kickoff-picker-display';
import { kickoffDateLabel, kickoffTimeLabel } from './kickoff-picker-labels';
import { localDateToParts, type KickoffPickerProps } from './kickoff-picker-props';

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
 * **So the control is not rendered until the host chooses again, and the exact parts never
 * leave the screen even then.** The rejected alternative was seeding midday and documenting it
 * — which displayed one kickoff while the form submitted another, and with Android seeding
 * differently again gave three answers to one question. **A named substitution is still a
 * substitution.**
 *
 * Round six caught the same contradiction one tap later: asking to reselect used to *replace*
 * the exact label with the noon pickers, so the screen read midday while the form still held
 * `02:30` and Create would submit `02:30`. The reselect is internal — the parent cannot see it
 * — so the arrangement, not the parent, has to keep the two honest. It does that by never
 * taking the value off screen and by labelling noon as what it is: where a replacement starts.
 *
 * **Submission is deliberately not blocked.** `02:30` is a real kickoff in Detroit; only this
 * host's phone cannot draw it. Gating Create on the device's zone would refuse a valid match.
 *
 * Reaching this state needs travel between opening the form and looking at it, which is rare —
 * and rare silent wrongness is exactly the kind this project has spent the week paying for.
 */
export function KickoffPicker({ value, onChange }: KickoffPickerProps) {
  const theme = useTheme();
  const [reselecting, setReselecting] = useState(false);
  const { pickers } = kickoffDisplay(value, reselecting);

  const wheels = pickers ? (
    <View style={styles.row}>
      <Host matchContents>
        <DatePicker
          selection={pickers.carrier}
          displayedComponents={['date']}
          onDateChange={(next) => { onChange(localDateToParts(next)); setReselecting(false); }}
        />
      </Host>
      <Host matchContents>
        <DatePicker
          selection={pickers.carrier}
          displayedComponents={['hourAndMinute']}
          onDateChange={(next) => { onChange(localDateToParts(next)); setReselecting(false); }}
        />
      </Host>
    </View>
  ) : null;

  if (pickers?.role === 'current') return wheels;

  return (
    <View style={styles.stack}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          reselecting
            ? `Kickoff is still ${kickoffDateLabel(value)} at ${kickoffTimeLabel(value)}. The pickers below replace it.`
            : `Kickoff ${kickoffDateLabel(value)} at ${kickoffTimeLabel(value)}. Your phone cannot show this time. Tap to choose again.`
        }
        onPress={() => setReselecting(true)}
        disabled={reselecting}
        style={[styles.explain, { borderColor: theme.border }]}
      >
        <ThemedText>{`${kickoffDateLabel(value)} · ${kickoffTimeLabel(value)}`}</ThemedText>
        <ThemedText type="caption" themeColor="warning">
          {reselecting
            ? 'Still your kickoff, until you choose below.'
            : 'Your phone’s clock skips this time. Tap to choose again.'}
        </ThemedText>
      </Pressable>

      {wheels ? (
        <View style={styles.stack}>
          <ThemedText type="caption">Replacement kickoff</ThemedText>
          {wheels}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  stack: { gap: 8 },
  explain: { borderWidth: 1, borderRadius: 10, padding: 12, gap: 4 },
});
