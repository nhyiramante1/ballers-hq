import { StyleSheet, TextInput, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { Radius, Spacing } from '@/constants/theme';

export function InviteField({ value, onChange, disabled = false }: {
  value: string; onChange(value: string): void; disabled?: boolean;
}) {
  const theme = useTheme();
  return <View style={styles.field}>
    <ThemedText type="smallBold">Who invited you? (optional)</ThemedText>
    <TextInput accessibilityLabel="Who invited you? Invite code" placeholder="6-character invite code"
      placeholderTextColor={theme.textSecondary} value={value} onChangeText={onChange}
      autoCapitalize="characters" autoCorrect={false} maxLength={6} editable={!disabled}
      style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundElement }]} />
    <ThemedText type="small" themeColor="textSecondary">Add a code in your first 7 days. Once saved, your inviter cannot be changed.</ThemedText>
  </View>;
}
const styles = StyleSheet.create({
  field: { gap: Spacing.two },
  input: { minHeight: 48, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.three, fontSize: 16 },
});
