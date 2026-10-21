import type { SquadVenue } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { AlertDialog } from '@/components/ui/alert-dialog';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function SquadPitchesContent({ squadName, venues, wide = false, busy = false, confirming,
  onAdd, onRemove, onConfirm, onCancel }: {
  squadName: string; venues: readonly SquadVenue[]; wide?: boolean; busy?: boolean; confirming: SquadVenue | null;
  onAdd(): void; onRemove(venue: SquadVenue): void; onConfirm(): void; onCancel(): void;
}) {
  const theme = useTheme();
  return <>
    <View style={[styles.heading, wide && styles.wideHeading]}>
      <View style={styles.copy}>
        <ThemedText type="caption" themeColor="primary">{squadName}</ThemedText>
        <ThemedText type="title" accessibilityRole="header">Pitches</ThemedText>
        <ThemedText themeColor="textSecondary">Places your squad plays. Every member can add a pitch.</ThemedText>
      </View>
      <ActionButton label="Add pitch" disabled={busy} onPress={onAdd} />
    </View>
    <ThemedText type="small" themeColor="textSecondary">
      Remove pitches you added, or ask an owner or manager. Existing matches keep their location.
    </ThemedText>
    {venues.length === 0 ? <View style={[styles.empty, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
      <ThemedText type="section">Your first pitch</ThemedText>
      <ThemedText themeColor="textSecondary">Add where your squad plays so everyone can find it when calling a match.</ThemedText>
    </View> : <View style={[styles.list, wide && styles.wideList]}>
      {venues.map(venue => <View key={venue.id} testID={`squad-pitch-${venue.id}`}
        style={[styles.card, wide && styles.wideCard, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
        <View style={styles.copy}>
          <ThemedText type="section">{venue.name}</ThemedText>
          <ThemedText themeColor="textSecondary">{venue.area}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">{venue.addedByDisplayName ? `Added by ${venue.addedByDisplayName}` : 'Added by a squad member'}</ThemedText>
          {venue.notes && <ThemedText type="small">{venue.notes}</ThemedText>}
        </View>
        {venue.canRemove && <ActionButton label="Remove" accessibilityLabel={`Remove ${venue.name}`}
          tone="warning" disabled={busy} onPress={() => onRemove(venue)} />}
      </View>)}
    </View>}
    {confirming && <AlertDialog title="Remove pitch?"
      message={`Remove ${confirming.name} from your squad's pitches? Existing and upcoming matches keep this location.`}
      onDismiss={onCancel} actions={[
        { label: 'Keep pitch', onPress: onCancel },
        { label: 'Remove pitch', emphasis: 'destructive', onPress: onConfirm },
      ]} />}
  </>;
}
const styles = StyleSheet.create({
  heading: { gap: Spacing.three }, wideHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  copy: { gap: Spacing.one, flexShrink: 1 },
  list: { gap: Spacing.three }, wideList: { flexDirection: 'row', flexWrap: 'wrap' },
  card: { padding: Spacing.three, gap: Spacing.three, borderWidth: 1, borderRadius: Radius.lg },
  wideCard: { flexBasis: '46%', flexGrow: 1, maxWidth: '50%' },
  empty: { padding: Spacing.four, gap: Spacing.two, borderWidth: 1, borderRadius: Radius.lg },
});
