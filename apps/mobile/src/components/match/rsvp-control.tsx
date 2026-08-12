import type { RsvpInput } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { ActionButton } from '@/components/ui/action-button';
import { Spacing } from '@/constants/theme';

export function RsvpControl({ value, disabled, onChange }: { value: string | null; disabled: boolean; onChange: (input: RsvpInput) => void }) {
  return (
    <View accessibilityLabel={`Current RSVP: ${value ?? 'none'}`} style={styles.controls}>
      <ActionButton label="I'm in" disabled={disabled || value === 'in'} onPress={() => onChange({ rsvp: 'in' })} />
      <ActionButton label="In if it locks" tone="secondary" disabled={disabled || value === 'conditional'} onPress={() => onChange({ rsvp: 'conditional' })} />
      <ActionButton label="I'm out" tone="secondary" disabled={disabled || value === 'out'} onPress={() => onChange({ rsvp: 'out' })} />
    </View>
  );
}

const styles = StyleSheet.create({ controls: { gap: Spacing.two } });
