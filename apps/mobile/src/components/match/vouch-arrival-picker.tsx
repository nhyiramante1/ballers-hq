import { defaultVouchArrival, validVouchArrival, vouchedArrivalFromClock } from '@campus-ball/shared/arrivals';
import type { MatchDetail, MatchPlayer } from '@campus-ball/shared/contract';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { AlertDialog } from '@/components/ui/alert-dialog';
import { ActionButton } from '@/components/ui/action-button';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function VouchArrivalPicker({ match, player, correcting = false, busy = false, error, onCancel, onSubmit }: {
  match: MatchDetail; player: MatchPlayer; correcting?: boolean; busy?: boolean; error?: string | null;
  onCancel(): void; onSubmit(input: { arrivedAt: string }): void;
}) {
  const theme = useTheme(), timeZone = match.squad.timezone;
  const now = new Date();
  const scheduled = new Date(player.arrangedArrivalAt ?? match.kickoffAt);
  const planned = defaultVouchArrival(player, match.kickoffAt, now);
  const initial = correcting && player.checkedInAt ? new Date(player.checkedInAt) : planned;
  const [picking, setPicking] = useState(correcting);
  const [clock, setClock] = useState(() => initial.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone }));
  const [validationError, setValidationError] = useState<string | null>(null);
  const selected = picking ? vouchedArrivalFromClock(match, clock, timeZone, now) : validVouchArrival(match, planned, now) ? planned : null;
  const time = planned.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone });
  return <AlertDialog title="When did they get there?" message={`${player.displayName}: record when they reached the pitch.`}
    onDismiss={busy ? undefined : onCancel} dismissible={!busy}
    footnote={<View style={styles.content}>
      <ActionButton label={`${scheduled > now ? 'Now (arrived early)' : player.arrangedArrivalAt ? 'Planned arrival' : 'At kickoff (on time)'} · ${time}`}
        tone={picking ? 'secondary' : 'primary'} disabled={busy || !validVouchArrival(match, planned, now)}
        onPress={() => { setPicking(false); setValidationError(null); }} />
      <ActionButton label="Pick a time" tone={picking ? 'primary' : 'secondary'} disabled={busy} onPress={() => setPicking(true)} />
      {picking && <TextInput accessibilityLabel="Actual arrival time" value={clock} onChangeText={value => { setClock(value); setValidationError(null); }}
        placeholder="HH:MM" maxLength={5} editable={!busy} autoCorrect={false}
        style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement, borderColor: theme.border }]} />}
      <ThemedText type="small" themeColor="textSecondary">{`Use the squad's local time (${timeZone}). Arrival can be up to an hour before kickoff, no later than now or full time plus grace.`}</ThemedText>
      {(validationError || error) && <ThemedText accessibilityRole="alert" themeColor="warning">{validationError || error}</ThemedText>}
    </View>} actions={[
      { label: 'Cancel', onPress: () => { if (!busy) onCancel(); } },
      { label: busy ? 'Saving...' : correcting ? 'Save arrival time' : 'Confirm arrival', emphasis: 'preferred', onPress: () => {
        if (busy) return;
        if (!selected || !validVouchArrival(match, selected, new Date())) { setValidationError('Choose a valid arrival time in HH:MM format.'); return; }
        onSubmit({ arrivedAt: selected.toISOString() });
      } },
    ]} />;
}
const styles = StyleSheet.create({ content: { gap: Spacing.two }, input: { minHeight: 48, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.two, fontSize: 18 } });
