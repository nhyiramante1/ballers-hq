import type { RsvpInput } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { ActionButton } from '@/components/ui/action-button';
import { Spacing } from '@/constants/theme';

export function RsvpControl({ value, disabled, onChange }: { value: string | null; disabled: boolean; onChange: (input: RsvpInput) => void }) {
  const options: Array<{ label: string; rsvp: RsvpInput['rsvp'] }> = [
    { label: "I'm in", rsvp: 'in' },
    { label: 'In if it locks', rsvp: 'conditional' },
    { label: "I'm out", rsvp: 'out' },
  ];

  return (
    <View accessibilityLabel={`Current RSVP: ${value ?? 'none'}`} style={styles.controls}>
      {options.map((option) => {
        const selected = value === option.rsvp;
        return (
          <ActionButton
            key={option.rsvp}
            label={selected ? `✓ ${option.label} · Selected` : option.label}
            accessibilityLabel={`${option.label}${selected ? ', selected' : ''}`}
            accessibilityState={{ selected, disabled }}
            tone={selected ? 'primary' : 'secondary'}
            disabled={disabled}
            onPress={() => onChange({ rsvp: option.rsvp })}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({ controls: { gap: Spacing.two } });
