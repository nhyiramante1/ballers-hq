// First, so the native splash is told to stay up before anything renders (owner, 2026-10-02).
import { launchSplash } from '@/lib/launch-splash';
import { useFonts } from 'expo-font';
import { DarkTheme, router, Stack, ThemeProvider, usePathname, useGlobalSearchParams } from 'expo-router';
import { normalizeReferralCode } from '@campus-ball/shared/referrals';
import { writePendingReferral } from '@/lib/pending-referral-store';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { PushRegistration } from '@/components/push-registration';
import { NoNativeImageDrag } from '@/components/no-native-image-drag';
import { NotificationRuntime } from '@/components/notification-runtime';
import { AutomaticCheckInRuntime } from '@/components/automatic-check-in-runtime';
import { PendingInvitationNotice } from '@/components/pending-invitation-notice';
import { ExperienceEntry } from '@/components/experience-entry';
import { ClientUpdateGate } from '@/components/client-update-gate';
import { OnboardingRedirect } from '@/components/onboarding-redirect';
import { TourRedirect } from '@/components/tour-redirect';
import { AppModeProvider } from '@/providers/app-mode-provider';
import { LaunchUpdateGate } from '@/components/update-runtime';
import { AuthSessionProvider } from '@/providers/auth-session-provider';
import { ExperienceModeProvider, useExperienceMode } from '@/providers/experience-mode-provider';
import { MatchApiProvider } from '@/providers/match-api-provider';
import { ThemePreferenceProvider } from '@/providers/theme-preference-provider';
import { experienceEntryRedirect, experienceProductTreeVisible } from '@/view-models/experience-entry';

export default function RootLayout() {
  // The script face for the jersey signature. Loaded non-blocking on purpose: the app must not
  // wait on a decorative font, so the signature falls back to the system face for the instant
  // before it registers, then swaps. Referencing the family before it loads is safe on both
  // platforms — it renders the fallback, it does not throw.
  useFonts({ DancingScript: require('@/assets/fonts/DancingScript.ttf') });
  useEffect(() => { launchSplash.start(); }, []);

  return (
    // Two providers, two jobs: React Navigation's ThemeProvider styles the navigator
    // chrome, while ThemePreferenceProvider owns the app's own Floodlit palette. The
    // navigator stays on DarkTheme until a toggle actually ships.
    <ThemePreferenceProvider>
      <LaunchUpdateGate>
        <ThemeProvider value={DarkTheme}>
          <AuthSessionProvider>
            <ExperienceModeProvider>
              <ExperienceRoot />
            </ExperienceModeProvider>
          </AuthSessionProvider>
        </ThemeProvider>
      </LaunchUpdateGate>
    </ThemePreferenceProvider>
  );
}

function ExperienceRoot() {
  const { mode, checkingSession } = useExperienceMode();
  const pathname = usePathname();
  const { ref } = useGlobalSearchParams<{ ref?: string }>();
  // Until the mode is known there is deliberately no product tree underneath the entry layer.
  // A restored lineup route therefore cannot draw the guest demo formation for even one frame.
  const entryOverlayVisible = mode === null;
  const productTreeVisible = experienceProductTreeVisible(mode);

  useEffect(() => {
    const redirect = experienceEntryRedirect(mode, checkingSession, pathname);
    const code = pathname === '/join' ? normalizeReferralCode(ref) : null;
    if (code) {
      let active = true;
      void writePendingReferral(code).then(() => { if (active && redirect) router.replace(redirect); });
      return () => { active = false; };
    }
    if (redirect) router.replace(redirect);
  }, [checkingSession, mode, pathname, ref]);

  return (
    /**
     * **CV-170. `react-native-gesture-handler` requires a root view above gesture detectors.**
     *
     * `FormationPitch` draws every player marker with a `GestureDetector`. It is rendered by the
     * tour, lineup, match, and squad-next-match surfaces; only the lineup screen had a local root.
     * This app-level root covers all four while the harmless nested lineup root remains. The
     * library's check is `__DEV__`-only, so production never threw — it silently ran markers whose
     * gestures were not registered. A development build is the only thing that surfaces it.
     */
    <GestureHandlerRootView style={styles.root}>
      <NoNativeImageDrag />
      <View style={styles.root}>
        <View
          style={styles.root}
          pointerEvents={entryOverlayVisible ? 'none' : 'auto'}
          aria-hidden={entryOverlayVisible}
          accessibilityElementsHidden={entryOverlayVisible}
          importantForAccessibility={entryOverlayVisible ? 'no-hide-descendants' : 'auto'}>
          {productTreeVisible && mode !== null && <MatchApiProvider key={mode}><AppModeProvider>
            {/* CB-14. Renders nothing; it exists so device registration runs once per app
                launch, inside the provider whose API it needs. */}
            {mode === 'real' && (
              <>
                <PushRegistration />
                <NotificationRuntime />
                <AutomaticCheckInRuntime />
              </>
            )}
            <OnboardingRedirect />
            {/* CV-102. Runs after OnboardingRedirect's own check, effectively — it refuses to
                fire until setup is already done, so the two never compete for the same
                navigation. */}
            <TourRedirect />
            <PendingInvitationNotice />
            <Stack screenOptions={{ headerShown: false }}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="entry" />
              <Stack.Screen name="sign-in" />
              <Stack.Screen name="match/[id]" />
              <Stack.Screen name="welcome" options={{ gestureEnabled: false }} />
              <Stack.Screen name="onboarding" />
              <Stack.Screen name="create" options={{ presentation: 'modal' }} />
              <Stack.Screen name="report" options={{ presentation: 'modal' }} />
              <Stack.Screen name="og-badge-reveal" options={{ presentation: 'modal' }} />
            </Stack>
          </AppModeProvider></MatchApiProvider>}
        </View>
        {entryOverlayVisible && (
          <View style={styles.entryLayer}>
            <ExperienceEntry />
          </View>
        )}
        <ClientUpdateGate />
      </View>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  entryLayer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 100 },
});
