import { DarkTheme, ThemeProvider } from 'expo-router';
import { Stack } from 'expo-router';

import { MatchApiProvider } from '@/providers/match-api-provider';

export default function RootLayout() {
  return (
    <ThemeProvider value={DarkTheme}>
      <MatchApiProvider>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="match/[id]" />
          <Stack.Screen name="create" options={{ presentation: 'modal' }} />
          <Stack.Screen name="dev/design-system" />
        </Stack>
      </MatchApiProvider>
    </ThemeProvider>
  );
}
