import type { RoleKind, TeamMode } from '@campus-ball/shared';
import { createMatchInput } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Screen } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { useTheme } from '@/hooks/use-theme';
import { kickoffIso } from '@/view-models/match';

const venueId = '30000000-0000-4000-8000-000000000001';
const roleOptions: RoleKind[] = ['ball', 'cones', 'bibs'];

export default function CreateMatchScreen() {
  const api = useMatchApi();
  const theme = useTheme();
  const [kickoffDate, setKickoffDate] = useState('2026-08-22');
  const [kickoffTime, setKickoffTime] = useState('4:00 PM');
  const [minPlayers, setMinPlayers] = useState('10');
  const [maxPlayers, setMaxPlayers] = useState('14');
  const [teamMode, setTeamMode] = useState<TeamMode>('none');
  const [requiredRoles, setRequiredRoles] = useState<RoleKind[]>(['ball']);
  const [notes, setNotes] = useState('');
  const [issues, setIssues] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const fieldStyle = [styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundElement }];
  const toggleRole = (role: RoleKind) => setRequiredRoles((current) => current.includes(role) ? current.filter((item) => item !== role) : [...current, role]);

  async function submit() {
    setServerError(null);
    const kickoffAt = kickoffIso(kickoffDate, kickoffTime);
    if (!kickoffAt) {
      setIssues({ kickoffAt: 'Use a real date and a time like 4:00 PM.' });
      return;
    }
    const maximum = maxPlayers.trim() === '' ? null : Number(maxPlayers);
    const minimum = Number(minPlayers);
    if (maximum !== null && maximum < minimum) {
      setIssues({ maxPlayers: 'Maximum players cannot be lower than players to lock.' });
      return;
    }
    const parsed = createMatchInput.safeParse({ venueId, kickoffAt, durationMin: 90, minPlayers: minimum, maxPlayers: maximum, teamMode, requiredRoles, notes: notes.trim() === '' ? null : notes.trim() });
    if (!parsed.success) {
      const nextIssues: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        nextIssues[key] ??= issue.message;
      }
      setIssues(nextIssues);
      return;
    }
    setIssues({});
    setPending(true);
    try {
      const match = await api.createMatch(parsed.data);
      router.replace(`/match/${match.id}` as never);
    } catch (cause) {
      setServerError(cause instanceof ApiClientError ? cause.message : 'Could not create this match.');
    } finally {
      setPending(false);
    }
  }

  return (
    <Screen>
      <ActionButton label="Cancel" tone="secondary" onPress={() => router.back()} />
      <ThemedText type="caption" themeColor="primary">CALL A BALL</ThemedText>
      <ThemedText type="title">New match</ThemedText>
      <Field label="Venue" error={issues.venueId}><ThemedText>Sarbah Field · Legon Campus</ThemedText></Field>
      <View style={styles.twoColumns}>
        <Field label="Kickoff date" error={issues.kickoffAt}><TextInput accessibilityLabel="Kickoff date" autoCapitalize="none" value={kickoffDate} onChangeText={setKickoffDate} style={fieldStyle} placeholder="YYYY-MM-DD" placeholderTextColor={theme.textSecondary} /></Field>
        <Field label="Kickoff time" error={issues.kickoffAt}><TextInput accessibilityLabel="Kickoff time" autoCapitalize="characters" value={kickoffTime} onChangeText={setKickoffTime} style={fieldStyle} placeholder="4:00 PM" placeholderTextColor={theme.textSecondary} /></Field>
      </View>
      <ThemedText type="caption" themeColor="textSecondary">Ghana time</ThemedText>
      <View style={styles.twoColumns}><Field label="Players to lock" error={issues.minPlayers}><TextInput accessibilityLabel="Players to lock" keyboardType="number-pad" value={minPlayers} onChangeText={setMinPlayers} style={fieldStyle} /></Field><Field label="Maximum (optional)" error={issues.maxPlayers}><TextInput accessibilityLabel="Maximum players" keyboardType="number-pad" value={maxPlayers} onChangeText={setMaxPlayers} style={fieldStyle} /></Field></View>
      <Field label="Teams" error={issues.teamMode}><View style={styles.options}>{(['none', 'draft', 'auto'] as TeamMode[]).map((mode) => <Choice key={mode} label={mode} selected={teamMode === mode} onPress={() => setTeamMode(mode)} />)}</View></Field>
      <Field label="Required roles" error={issues.requiredRoles}><View style={styles.options}>{roleOptions.map((role) => <Choice key={role} label={role} selected={requiredRoles.includes(role)} onPress={() => toggleRole(role)} />)}</View></Field>
      <Field label="Notes (optional)" error={issues.notes}><TextInput accessibilityLabel="Match notes" multiline value={notes} onChangeText={setNotes} style={[fieldStyle, styles.notes]} /></Field>
      {serverError && <ThemedText themeColor="warning">{serverError}</ThemedText>}
      <ActionButton label={pending ? 'Calling ball…' : 'Call the ball'} disabled={pending} onPress={submit} />
    </Screen>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return <View style={styles.field}><ThemedText type="label">{label}</ThemedText>{children}{error && <ThemedText type="caption" themeColor="warning">{error}</ThemedText>}</View>;
}

function Choice({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const theme = useTheme();
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={[styles.choice, { borderColor: selected ? theme.primary : theme.border, backgroundColor: theme.backgroundElement }]}><ThemedText type="caption" themeColor={selected ? 'primary' : 'textSecondary'}>{label}</ThemedText></Pressable>;
}

const styles = StyleSheet.create({ field: { flex: 1, gap: Spacing.one }, input: { minHeight: 48, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.compact, fontSize: 16 }, notes: { minHeight: 96, paddingVertical: Spacing.compact, textAlignVertical: 'top' }, twoColumns: { flexDirection: 'row', gap: Spacing.two }, options: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two }, choice: { borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: Spacing.compact, paddingVertical: Spacing.two } });
