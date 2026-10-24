import { View, StyleSheet } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Spacing } from '@/constants/theme';

export function InviteCodeCard({ code, qualifiedCount, pending, onShare }: {
  code: string; qualifiedCount: number; pending: boolean; onShare(): void;
}) {
  return <View style={styles.card}>
    <ThemedText type="section">Your invite code</ThemedText>
    <ThemedText type="title" selectable>{code}</ThemedText>
    <ThemedText themeColor="textSecondary">{qualifiedCount} {qualifiedCount === 1 ? 'player' : 'players'} joined with your code</ThemedText>
    <ActionButton label="Share invite code" tone="secondary" disabled={pending} onPress={onShare}
      icon={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' }} />
  </View>;
}
const styles = StyleSheet.create({ card: { gap: Spacing.three } });
