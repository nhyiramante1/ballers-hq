import { DarkTheme, ThemeProvider } from 'expo-router';
import { Stack } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { PushRegistration } from '@/components/push-registration';
import { NotificationRuntime } from '@/components/notification-runtime';
import { ExperienceEntry } from '@/components/experience-entry';
import { OnboardingRedirect } from '@/components/onboarding-redirect';
import { AuthSessionProvider } from '@/providers/auth-session-provider';
import { ExperienceModeProvider, useExperienceMode } from '@/providers/experience-mode-provider';
import { MatchApiProvider } from '@/providers/match-api-provider';
import { ThemePreferenceProvider } from '@/providers/theme-preference-provider';

export default function RootLayout() {
  return (
    // Two providers, two jobs: React Navigation's ThemeProvider styles the navigator
    // chrome, while ThemePreferenceProvider owns the app's own Floodlit palette. The
    // navigator stays on DarkTheme until a toggle actually ships.
    <ThemePreferenceProvider>
      <ThemeProvider value={DarkTheme}>
        <AuthSessionProvider>
          <ExperienceModeProvider>
            <ExperienceRoot />
          </ExperienceModeProvider>
        </AuthSessionProvider>
      </ThemeProvider>
    </ThemePreferenceProvider>
  );
}

function ExperienceRoot() {
  const { mode } = useExperienceMode();

  return (
    <View style={styles.root}>
      <View
        style={styles.root}
        pointerEvents={mode === null ? 'none' : 'auto'}
        aria-hidden={mode === null}
        accessibilityElementsHidden={mode === null}
        importantForAccessibility={mode === null ? 'no-hide-descendants' : 'auto'}>
        <MatchApiProvider key={mode ?? 'choosing'}>
          {/* CB-14. Renders nothing; it exists so device registration runs once per app
              launch, inside the provider whose API it needs. */}
          {mode === 'real' && (
            <>
              <PushRegistration />
              <NotificationRuntime />
            </>
          )}
          <OnboardingRedirect />
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="match/[id]" />
            <Stack.Screen name="onboarding" />
            <Stack.Screen name="create" options={{ presentation: 'modal' }} />
            <Stack.Screen name="dev/design-system" />
          </Stack>
        </MatchApiProvider>
      </View>
      {mode === null && (
        <View style={styles.entryLayer}>
          <ExperienceEntry />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  entryLayer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 100 },
});
