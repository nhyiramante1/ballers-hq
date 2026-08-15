import { APP_NAME } from '@campus-ball/shared/config';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppleSignInButton } from '@/components/auth/apple-sign-in-button';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useAuthClient } from '@/providers/auth-session-provider';
import { PROVIDER_LABEL, signInLanding, startSocialSignIn, type SocialProvider } from '@/view-models/sign-in';

/**
 * Signing in, on the phone.
 *
 * The web sign-in page is the precedent for what this has to achieve and not for how it
 * looks. That one is a card centred in a viewport with a header above it; a phone screen
 * is the whole surface, so the argument for having an account gets room to be read rather
 * than being compressed into a panel.
 *
 * **The pending state behaves differently here than on web, and the difference is real.**
 * On web the happy path ends in a full-page navigation to Google, so that button leaves
 * `pending` true deliberately — re-enabling it would flash it live for the instant before
 * the page is replaced. On native the browser opens *over* a still-mounted app and comes
 * back through the `realballers://` scheme, and the most likely way it comes back is the
 * user dismissing it. Leaving the button disabled would strand them on a screen whose only
 * control is dead. So `pending` clears on every path.
 */
export default function SignInScreen() {
  const authClient = useAuthClient();
  const [pending, setPending] = useState<SocialProvider | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function signIn(provider: SocialProvider) {
    setPending(provider);
    setError(null);
    // Both wrapped, and the asymmetry that used to be here is settled rather than tidied.
    // CB-24 asked whether passing `signIn.social` detached loses its receiver. It does
    // not: Better Auth resolves it through `createDynamicPathProxy`, whose apply trap is
    // `async (_, __, args)` — it ignores the target *and* `thisArg`, closing over the
    // route path and the fetch client lexically (`better-auth/dist/client/proxy.mjs:31`).
    // So detaching was safe; it just did not match the call beside it, and one of the two
    // forms had to be wrong to read. Arrows for both, because a reader should not have to
    // open the proxy source to know why one argument looked different from the other.
    const outcome = await startSocialSignIn(
      provider,
      (input) => authClient.signIn.social(input),
      () => authClient.getSession(),
    );
    if (!outcome.ok) {
      setError(outcome.message);
      setPending(null);
      return;
    }
    // The path CV-13 never wrote. Everything in that branch reasoned about failure —
    // clearing pending, staying silent on cancellation, not stranding anyone — and left
    // the case where it works doing nothing at all, which is what the owner hit on the
    // first real device sign-in.
    const landing = signInLanding(router.canGoBack());
    if (landing.action === 'back') router.back();
    else router.replace(landing.href);
  }

  return (
    <Screen>
      <ThemedText type="caption" themeColor="primary">
        {APP_NAME.toUpperCase()}
      </ThemedText>

      <View style={styles.heading}>
        <ThemedText type="title">Sign in</ThemedText>
        {/* The same argument the web page makes, because it is the true one: the account
            exists so the count means something, not to gate a feature. */}
        <ThemedText themeColor="textSecondary">
          Your account is how the count stays honest. Turning up and dropping out are both
          recorded against you, and neither means anything if anybody can be anyone.
        </ThemedText>
      </View>

      {/* **Apple first, and no longer sharing our button.** CV-19 matched the app's visual
          system and flagged that Apple's guidelines govern the mark; CV-21 is the owner
          ruling that the review rule wins. Apple's button is drawn by Apple on iOS, so it
          looks like theirs and not like ours — deliberately.

          Prominence parity still holds and still matters: both are full width and 48 tall,
          and Apple renders first. Both disable while either is in flight, because two
          concurrent OAuth flows overwrite each other's `state` and would open two browsers
          over the app. */}
      <AppleSignInButton disabled={pending !== null} onPress={() => signIn('apple')} />
      <ActionButton
        label={pending === 'google' ? 'Opening…' : PROVIDER_LABEL.google}
        disabled={pending !== null}
        onPress={() => signIn('google')}
      />

      {error && (
        <ThemedText accessibilityRole="alert" themeColor="warning">
          {error}
        </ThemedText>
      )}

      <View style={styles.footnote}>
        <ThemedText type="small" themeColor="textSecondary">
          Only here to see a match someone shared? You do not need an account — open their
          link and tap in as a guest.
        </ThemedText>
      </View>

      <ActionButton label="Not now" tone="secondary" onPress={() => router.back()} />

      {/* The OAuth round-trip diagnostic, kept after CV-15 rather than removed with it —
          `APPLE_CLIENT_SECRET` expires every six months with no failing test, and the
          symptom will look exactly like CV-15 did. Development builds only, so it cannot
          ship, and it has to be reachable from a phone with no Metro console. */}
      {__DEV__ && (
        <ActionButton
          label="Trace sign-in (dev)"
          tone="secondary"
          onPress={() => router.push('/sign-in-trace')}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { gap: Spacing.two },
  footnote: { paddingTop: Spacing.two },
});
