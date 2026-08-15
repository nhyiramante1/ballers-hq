import type { PlayerSummary } from '@campus-ball/shared/contract';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Avatar } from '@/components/ui/avatar';
import { ActionButton } from '@/components/ui/action-button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { useAuthClient } from '@/providers/auth-session-provider';
import { isSignedOut } from '@/view-models/sign-in';

/**
 * Account.
 *
 * **A screen rather than a button on the profile tab**, settled by the owner. Sign-out is
 * the only thing on it today, and a lone button would not have justified the route — but
 * account deletion is fully specified and lands here, and Apple requires it in-app. Bolting
 * sign-out onto the profile tab would mean designing this surface twice, the second time
 * under a review deadline.
 *
 * Reached from Profile. Deliberately not a fourth bottom tab: the tabs are the three things
 * the product is about — what is on, who is playing, how you are doing — and account
 * settings are not a fourth peer of those.
 *
 * **Loads on mount rather than on focus, unlike the tabs.** The tabs stay mounted behind
 * whatever is pushed over them, which is why they need `useFocusEffect` and the refresh
 * tracker; this screen is pushed and unmounts when dismissed, so it is fresh every time it
 * appears. Using the tracker here would be copying a shape rather than a reason.
 */
export default function AccountScreen() {
  const api = useMatchApi();
  const authClient = useAuthClient();
  const [player, setPlayer] = useState<PlayerSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setPlayer(await api.me());
    } catch (cause) {
      // Nothing to show and nothing to sign out of. Sending them to sign-in is the only
      // useful answer, and it is the same rule the tabs apply.
      if (isSignedOut(cause)) router.replace('/sign-in');
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => void load(), [load]);

  async function signOut() {
    setPending(true);
    setError(null);
    try {
      await authClient.signOut();
    } catch {
      // The plugin clears its stored session when the sign-out *response* arrives
      // (`@better-auth/expo` client.js:340), so a failed request leaves you signed in. Say
      // so rather than navigating to a signed-out screen that is not true.
      setError('Could not sign out. Check your connection and try again.');
      setPending(false);
      return;
    }
    // Home, replaced rather than pushed: there is nothing to go back to once the session
    // is gone, and Home is the screen that already knows how to be signed out.
    router.replace('/');
  }

  return (
    <Screen>
      <View style={styles.pinnedRow}>
        <ActionButton label="Back" tone="secondary" onPress={() => router.back()} />
      </View>

      <ThemedText type="caption" themeColor="primary">ACCOUNT</ThemedText>

      {loading && <ThemedText themeColor="textSecondary">Loading…</ThemedText>}

      {player && (
        <View style={styles.identity}>
          <Avatar displayName={player.displayName} avatarUrl={player.avatarUrl} size="md" />
          {/* Named, because "sign out" without saying out of what is a question the screen
              should not make anyone answer from memory — and more so once a person can be
              in more than one squad. */}
          <ThemedText type="section">{player.displayName}</ThemedText>
        </View>
      )}

      {/* No confirmation, on the owner's instruction and for a reason worth keeping: signing
          out is reversible and dressing it as though it were not would make the dialog that
          *should* stop someone — deleting an account — indistinguishable from routine. */}
      <ActionButton
        label={pending ? 'Signing out…' : 'Sign out'}
        tone="secondary"
        disabled={pending}
        onPress={signOut}
      />

      {error && (
        <ThemedText accessibilityRole="alert" themeColor="warning">
          {error}
        </ThemedText>
      )}

      {/* Deliberately empty below this line. Match notifications need a stored preference
          that `schema.ts` does not have, and account deletion needs the endpoint from
          QUESTIONS.md §5b. Both belong here; neither is a control that can be built with
          nowhere to save to. */}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pinnedRow: { flexDirection: 'row' },
  identity: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
});
