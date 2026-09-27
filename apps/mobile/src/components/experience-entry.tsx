import { APP_NAME } from '@campus-ball/shared/config';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { LoadingBall } from '@/components/ui/loading-ball';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useExperienceMode } from '@/providers/experience-mode-provider';
import { GUEST_ENTRY_ROUTE } from '@/view-models/role-choice';

export function ExperienceEntry() {
  const theme = useTheme();
  const {
    browseAsGuest,
    checkingSession,
    retrySession,
    sessionUnavailable,
    useRealAccount,
  } = useExperienceMode();

  if (sessionUnavailable) {
    return (
      <SafeAreaView style={[styles.safeArea, styles.centered, { backgroundColor: theme.background }]}>
        <View style={styles.unavailable}>
          <ThemedText type="title">Can’t reach {APP_NAME}</ThemedText>
          <ThemedText themeColor="textSecondary">
            Your account is still on this phone. Check your connection and try again.
          </ThemedText>
          <ActionButton label="Try again" onPress={retrySession} />
        </View>
      </SafeAreaView>
    );
  }

  if (checkingSession) {
    return (
      <SafeAreaView style={[styles.safeArea, styles.centered, { backgroundColor: theme.background }]}>
        <LoadingBall label={`Opening ${APP_NAME}…`} />
      </SafeAreaView>
    );
  }

  function enterRealApp() {
    useRealAccount();
    setTimeout(() => router.replace('/sign-in'), 0);
  }

  function enterDemoApp() {
    browseAsGuest();
    // Owner, 2026-09-27: the demo starts at the role choice every time.
    setTimeout(() => router.replace(GUEST_ENTRY_ROUTE), 0);
  }

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
      <View style={styles.content}>
        <View style={styles.brand}>
          <ThemedText type="caption" themeColor="primary">{APP_NAME.toUpperCase()}</ThemedText>
          <ThemedText type="title">How do you want to enter?</ThemedText>
          <ThemedText themeColor="textSecondary">
            Join your real squad, or look around a complete fictional version of the app first.
          </ThemedText>
        </View>

        <View style={[styles.choice, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
          <ThemedText type="section">Sign in</ThemedText>
          <ThemedText themeColor="textSecondary">
            Use your real account to join or create a squad, RSVP, and take part in matches.
          </ThemedText>
          <ActionButton label={`Sign in to ${APP_NAME}`} onPress={enterRealApp} />
        </View>

        <View style={[styles.choice, styles.demoChoice, { backgroundColor: theme.backgroundSelected, borderColor: theme.primary }]}>
          <View style={styles.demoHeading}>
            <ThemedText type="section">Browse as guest</ThemedText>
            <View style={[styles.demoPill, { backgroundColor: theme.primary }]}>
              <ThemedText type="caption" style={{ color: theme.onPrimary }}>DEMO</ThemedText>
            </View>
          </View>
          <ThemedText themeColor="textSecondary">
            Explore the whole app with made-up squads, players, and matches. Nothing you see is real,
            and your demo changes never affect anyone.
          </ThemedText>
          <ActionButton label="Browse the demo app" tone="secondary" onPress={enterDemoApp} />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  centered: { alignItems: 'center', justifyContent: 'center' },
  unavailable: {
    width: '100%',
    maxWidth: MaxContentWidth,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  content: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    justifyContent: 'center',
    padding: Spacing.three,
    gap: Spacing.three,
  },
  brand: { gap: Spacing.two, marginBottom: Spacing.two },
  choice: { borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.three, gap: Spacing.two },
  demoChoice: { borderWidth: 2 },
  demoHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  demoPill: { borderRadius: Radius.pill, paddingHorizontal: Spacing.two, paddingVertical: Spacing.one },
});
