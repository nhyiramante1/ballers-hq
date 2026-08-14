import type { RsvpInput } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Spacing } from '@/constants/theme';

export type HandoffCandidate = { userId: string; displayName: string };

/**
 * The host's extra step on the way out.
 *
 * `choosing` is a prop rather than local state on purpose: the mobile test project runs
 * without a renderer — it calls components as plain functions and reads the returned
 * elements — so a `useState` here would put this whole control beyond the reach of its
 * own tests. The screen owns the flag.
 */
export type HostHandoff = {
  choosing: boolean;
  candidates: HandoffCandidate[];
  onStart: () => void;
  onCancel: () => void;
  /** Drops the host out *and* passes the ball in one call. Null auto-picks. */
  onHandOff: (nomineeId: string | null) => void;
};

export function RsvpControl({ value, disabled, onChange, host }: {
  value: string | null;
  disabled: boolean;
  onChange: (input: RsvpInput) => void;
  host?: HostHandoff | null;
}) {
  if (host?.choosing) {
    return (
      <View accessibilityLabel="Choose who takes over as host" style={styles.controls}>
        {host.candidates.length === 0 ? (
          <>
            <ThemedText themeColor="textSecondary">
              Nobody else is confirmed yet, so there is no one to take over. You can still drop
              out — the ball stays yours until someone else confirms.
            </ThemedText>
            <ActionButton
              label="Drop out anyway"
              accessibilityLabel="Drop out without handing over hosting"
              disabled={disabled}
              onPress={() => host.onHandOff(null)}
            />
          </>
        ) : (
          <>
            <ThemedText themeColor="textSecondary">
              You are hosting, so someone has to hold the ball after you go.
            </ThemedText>
            <ActionButton
              label="Drop out, pass to the most reliable"
              accessibilityLabel="Drop out and hand hosting to the most reliable confirmed player"
              disabled={disabled}
              onPress={() => host.onHandOff(null)}
            />
            <ThemedText type="label" themeColor="textSecondary">Or hand it to someone specific</ThemedText>
            {host.candidates.map((candidate) => (
              <ActionButton
                key={candidate.userId}
                label={candidate.displayName}
                accessibilityLabel={`Drop out and hand hosting to ${candidate.displayName}`}
                tone="secondary"
                disabled={disabled}
                onPress={() => host.onHandOff(candidate.userId)}
              />
            ))}
          </>
        )}
        <ActionButton
          label="Never mind, I'm staying in"
          tone="secondary"
          disabled={disabled}
          onPress={host.onCancel}
        />
      </View>
    );
  }

  const options: Array<{ label: string; rsvp: RsvpInput['rsvp'] }> = [
    { label: "I'm in", rsvp: 'in' },
    { label: 'In if it locks', rsvp: 'conditional' },
    { label: "I'm out", rsvp: 'out' },
  ];

  return (
    <View accessibilityLabel={`Current RSVP: ${value ?? 'none'}`} style={styles.controls}>
      {options.map((option) => {
        const selected = value === option.rsvp;
        // A host's drop-out opens the successor step; every other tap is unchanged and
        // immediate. The step never blocks the drop — every path out of it still drops.
        const handOff = option.rsvp === 'out' && host != null;
        return (
          <ActionButton
            key={option.rsvp}
            label={selected ? `✓ ${option.label} · Selected` : option.label}
            accessibilityLabel={`${option.label}${selected ? ', selected' : ''}`}
            accessibilityState={{ selected, disabled }}
            tone={selected ? 'primary' : 'secondary'}
            disabled={disabled}
            onPress={() => (handOff ? host.onStart() : onChange({ rsvp: option.rsvp }))}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({ controls: { gap: Spacing.two } });
