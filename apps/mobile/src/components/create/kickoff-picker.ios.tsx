import { DatePicker, Host } from '@expo/ui/swift-ui';
import { View, StyleSheet } from 'react-native';

import { localDateToParts, partsToDisplayCarrier, type KickoffPickerProps } from './kickoff-picker-props';

/**
 * The iOS kickoff picker — CV-50.
 *
 * **Controlled**: SwiftUI's `DatePicker` takes `selection` and reports `onDateChange`, so the
 * screen owns the value. Android's is dialog-based and reports differently, which is why these
 * are separate files rather than one component with a `Platform.OS` branch carrying both
 * shapes and both sets of state.
 *
 * **Compact, opening on tap** — the owner's choice, recorded on the board. Inline wheels are
 * taller than the rest of the create form together and would push every field below them off
 * the first screen.
 *
 * **The `Date` exists only at this edge**, and it comes from `partsToDisplayCarrier` rather
 * than a raw construction: a wall time that is valid at the pitch can be missing in the
 * device's own zone, where `new Date(...)` would silently show a different hour. Nothing
 * upstream ever sees a carrier — one in shared state is what got the first attempt withdrawn.
 *
 * Two pickers write one value: date and time are separate SwiftUI components because a
 * combined one renders as a single squeezed control, and each reports the whole selection.
 */
export function KickoffPicker({ value, onChange }: KickoffPickerProps) {
  // `partsToDisplayCarrier`, not a raw construction: a wall time valid in Detroit can be
  // missing in the device's zone, and `new Date(...)` would silently show a different hour.
  const carrier = partsToDisplayCarrier(value);

  return (
    <View style={styles.row}>
      <Host matchContents>
        <DatePicker
          selection={carrier}
          displayedComponents={['date']}
          onDateChange={(next) => onChange(localDateToParts(next))}
        />
      </Host>
      <Host matchContents>
        <DatePicker
          selection={carrier}
          displayedComponents={['hourAndMinute']}
          onDateChange={(next) => onChange(localDateToParts(next))}
        />
      </Host>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
});
