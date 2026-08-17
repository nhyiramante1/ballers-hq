import { Host, DatePicker } from '@expo/ui/swift-ui';
import { View } from 'react-native';

import type { KickoffPickerProps } from './kickoff-picker-props';

/**
 * The iOS kickoff picker — CV-50.
 *
 * **Controlled**: SwiftUI's `DatePicker` takes `selection` and reports `onDateChange`, so the
 * screen owns the value and this renders it. The Android half is the opposite and that is why
 * these are two files rather than one component with a `Platform.OS` branch — see
 * `kickoff-picker-props.ts` for the contract they share.
 *
 * **`.compact` by default, which is what the owner chose**: the field shows the chosen value
 * and opens the system picker on tap. The inline wheels would be taller than the rest of the
 * form put together and would push every field below them off the first screen.
 *
 * **Two pickers, one instant.** Date and time are separate SwiftUI components because a
 * combined one renders as a single squeezed control; they write to the same `Date`, so the
 * screen still holds exactly one kickoff and there is no pair to disagree.
 *
 * `Host` is required — SwiftUI views cannot mount directly into a React Native tree — and
 * `matchContents` sizes it to the control rather than letting it claim the row.
 */
export function KickoffPicker({ value, onChange }: KickoffPickerProps) {
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Host matchContents>
        <DatePicker
          selection={value}
          displayedComponents={['date']}
          onDateChange={onChange}
        />
      </Host>
      <Host matchContents>
        <DatePicker
          selection={value}
          displayedComponents={['hourAndMinute']}
          onDateChange={onChange}
        />
      </Host>
    </View>
  );
}
