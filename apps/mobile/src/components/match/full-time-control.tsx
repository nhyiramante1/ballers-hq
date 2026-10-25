import { StyleSheet, View } from 'react-native';
import { ActionButton } from '@/components/ui/action-button';
import { Section } from '@/components/ui/section';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function FullTimeControl({ prominent, pending, onConfirm }: {
  prominent: boolean; pending: boolean; onConfirm(): void;
}) {
  const theme = useTheme();
  const button = <ActionButton label="Full time" tone={prominent ? 'warning' : 'secondary'} disabled={pending} onPress={onConfirm} />;
  return prominent ? <View testID="full-time-prominent" style={[styles.callout, { borderColor: theme.warning, backgroundColor: theme.backgroundElement }]}>
    <ThemedText type="section">Still playing?</ThemedText>
    <ThemedText themeColor="textSecondary">Tap Full time when the game ends so ratings open.</ThemedText>
    {button}
  </View> : <Section title="Match control">
    <ThemedText themeColor="textSecondary">The game finished before its scheduled time? End it so ratings open now.</ThemedText>
    {button}
  </Section>;
}
const styles = StyleSheet.create({ callout: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.three, gap: Spacing.three } });
