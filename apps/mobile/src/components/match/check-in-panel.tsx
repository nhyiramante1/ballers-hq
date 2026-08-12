import type { MatchDetail } from '@campus-ball/shared/contract';
import { StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function CheckInPanel({ match, lat, lng, pending, error, onLatChange, onLngChange, onSubmit }: { match: MatchDetail; lat: string; lng: string; pending: boolean; error: string | null; onLatChange: (value: string) => void; onLngChange: (value: string) => void; onSubmit: () => void }) {
  const theme = useTheme();
  const inputStyle = [styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundElement }];
  return <View style={styles.panel}><ThemedText type="section">Check in at {match.venue.name}</ThemedText><ThemedText themeColor="textSecondary">Check-in opens 30 minutes before kickoff. You must be within {match.venue.checkinRadiusM} m of the venue.</ThemedText><View style={styles.coordinates}><View style={styles.field}><ThemedText type="label">Latitude</ThemedText><TextInput accessibilityLabel="Latitude" keyboardType="numbers-and-punctuation" value={lat} onChangeText={onLatChange} style={inputStyle} /></View><View style={styles.field}><ThemedText type="label">Longitude</ThemedText><TextInput accessibilityLabel="Longitude" keyboardType="numbers-and-punctuation" value={lng} onChangeText={onLngChange} style={inputStyle} /></View></View>{error && <ThemedText themeColor="warning">{error}</ThemedText>}<ActionButton label={pending ? 'Checking in…' : 'Check in'} disabled={pending} onPress={onSubmit} /></View>;
}

const styles = StyleSheet.create({ panel: { gap: Spacing.three }, coordinates: { flexDirection: 'row', gap: Spacing.two }, field: { flex: 1, gap: Spacing.one }, input: { minHeight: 48, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.compact } });
