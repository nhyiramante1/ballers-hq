import { DarkTheme, ThemeProvider } from 'expo-router';
import { Stack } from 'expo-router';

import { PushRegistration } from '@/components/push-registration';
import { MatchApiProvider } from '@/providers/match-api-provider';
import { ThemePreferenceProvider } from '@/providers/theme-preference-provider';

export default function RootLayout() {
  return (
    // Two providers, two jobs: React Navigation's ThemeProvider styles the navigator
    // chrome, while ThemePreferenceProvider owns the app's own Floodlit palette. The
    // navigator stays on DarkTheme until a toggle actually ships.
    <ThemePreferenceProvider>
      <ThemeProvider value={DarkTheme}>
        <MatchApiProvider>
          {/* CB-14. Renders nothing; it exists so device registration runs once per app
              launch, inside the provider whose API it needs. */}
          <PushRegistration />
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="match/[id]" />
            <Stack.Screen name="create" options={{ presentation: 'modal' }} />
            <Stack.Screen name="dev/design-system" />
          </Stack>
        </MatchApiProvider>
      </ThemeProvider>
    </ThemePreferenceProvider>
  );
}
