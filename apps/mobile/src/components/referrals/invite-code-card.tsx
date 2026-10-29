import { useState, type ReactNode } from 'react';
import { Clipboard, Platform, Pressable, View, StyleSheet } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function InviteCodeCard({ code, qualifiedCount, pending, onShare, children, failed = false }: {
  code: string | null; qualifiedCount: number | null; pending: boolean; onShare(): void;
  children?: ReactNode; failed?: boolean;
}) {
  const theme = useTheme();
  const [copyStatus, setCopyStatus] = useState<{ code: string; message: string } | null>(null);
  async function copy() {
    if (!code) return;
    try {
      // Use the clipboard already shipped in the runtime; no new native module for an OTA change.
      if (Platform.OS === 'web') await navigator.clipboard.writeText(code);
      else Clipboard.setString(code);
      setCopyStatus({ code, message: 'Copied' });
    } catch { setCopyStatus({ code, message: 'Select code to copy' }); }
  }
  return <View testID="invite-code-card" style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.primary }]}>
    <ThemedText type="caption" themeColor="primary">Your invite code</ThemedText>
    <Pressable accessibilityRole="button" accessibilityLabel={code ? `Copy invite code ${code}` : 'Loading invite code'}
      accessibilityState={{ disabled: !code, busy: !code && !failed }} disabled={!code} onPress={() => { void copy(); }}
      style={({ pressed }) => [styles.codeButton, pressed && styles.pressed]}>
      <ThemedText selectable type="title" style={[styles.code, !code && { color: theme.textSecondary }]}>{code ?? '······'}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary" accessibilityLiveRegion="polite">
        {code ? (copyStatus?.code === code ? copyStatus.message : 'Tap to copy') : failed ? 'Code unavailable' : 'Loading your code…'}
      </ThemedText>
    </Pressable>
    <View style={[styles.stat, { borderColor: theme.border }]}>
      <ThemedText type="section">{qualifiedCount ?? '—'}</ThemedText>
      <View style={styles.statCopy}>
        <ThemedText type="smallBold">Qualified {qualifiedCount === 1 ? 'recruit' : 'recruits'}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">Joined a squad with your code</ThemedText>
      </View>
    </View>
    <ActionButton label="Share invite code" disabled={pending || !code} onPress={onShare}
      icon={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' }} />
    {children}
  </View>;
}
const styles = StyleSheet.create({
  card: { gap: Spacing.three, padding: Spacing.four, borderWidth: 1, borderRadius: Radius.lg },
  codeButton: { minHeight: 88, justifyContent: 'center', gap: Spacing.one },
  code: { fontFamily: Fonts.mono, fontSize: 36, lineHeight: 48, letterSpacing: 3 },
  pressed: { opacity: 0.65 },
  stat: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, borderTopWidth: 1, paddingTop: Spacing.three, minHeight: 64 },
  statCopy: { flex: 1 },
});
