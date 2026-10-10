import { APP_NAME } from '@campus-ball/shared/config';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { AppleSignInButton } from '@/components/auth/apple-sign-in-button';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useAuthClient } from '@/providers/auth-session-provider';
import { useMatchApi } from '@/hooks/use-match-api';
import { useExperienceMode } from '@/providers/experience-mode-provider';
import {
  PROVIDER_LABEL,
  signInLanding,
  webSignInCallbackURL,
  socialButtonDimmed,
  socialSignInStatus,
  startSocialSignIn,
  type SocialProvider,
} from '@/view-models/sign-in';
import { needsOnboarding } from '@/view-models/onboarding';
import { needsRoleChoice } from '@/view-models/role-choice';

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
  const params = useLocalSearchParams<{ returnTo?: string | string[] }>();
  const returnTo = typeof params.returnTo === 'string' ? params.returnTo : undefined;
  const authClient = useAuthClient();
  const api = useMatchApi();
  const { browseAsGuest, returnToChoices } = useExperienceMode();
  const [pending, setPending] = useState<SocialProvider | null>(null);
  const [error, setError] = useState<string | null>(null);
  /**
   * The guard against two concurrent flows, now that Google stays pressable-looking while Apple is
   * in flight. A ref, not `pending`: a second tap can land before the render that sets it.
   */
  const inFlight = useRef<SocialProvider | null>(null);
  const googleDimmed = socialButtonDimmed('google', pending);
  const status = socialSignInStatus(pending);
  const localBrowserPreview = Platform.OS === 'web' && __DEV__ && !process.env.EXPO_PUBLIC_API_URL;

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;

    // A person can leave for the provider and then use Back. Browsers commonly restore this
    // page from the back/forward cache, including its React state, so the deliberately-pending
    // button would otherwise come back dead. A fresh reload already starts idle; `pageshow` is
    // the missing signal for the preserved-page case.
    const resetRestoredSignIn = () => {
      inFlight.current = null;
      setPending(null);
    };
    window.addEventListener('pageshow', resetRestoredSignIn);
    return () => window.removeEventListener('pageshow', resetRestoredSignIn);
  }, []);

  async function signIn(provider: SocialProvider) {
    if (localBrowserPreview) {
      setError(`Sign-in is not connected in this local browser preview. Use an installed ${APP_NAME} development build.`);
      return;
    }
    if (inFlight.current) return;
    inFlight.current = provider;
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
      // On the web the app lives under ball.nhyiramante.com/app (web app phase 1, 2026-10-05), so the
      // provider must send the browser back there, not to the site's home page.
      Platform.OS === 'web'
        ? webSignInCallbackURL(returnTo, process.env.EXPO_PUBLIC_WEB_BASE_URL)
        : undefined,
      Platform.OS === 'web',
    );
    // The page is leaving for the provider: keep the button in its pending state, show nothing.
    if (!outcome.ok && outcome.leaving) return;
    if (!outcome.ok) {
      setError(outcome.message);
      inFlight.current = null;
      setPending(null);
      return;
    }
    try {
      const profile = await api.me();
      // The role choice before setup: what setup asks depends on the answer.
      if (needsRoleChoice(profile)) {
        router.replace('/welcome');
        return;
      }
      if (needsOnboarding(profile.onboardingVersion)) {
        router.replace('/onboarding');
        return;
      }
    } catch {
      // The normal landing screens already explain a profile/network load failure. A valid
      // session should not be held on the sign-in screen after the provider completed.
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
          and Apple renders first. Both are unavailable while either is in flight, because two
          concurrent OAuth flows overwrite each other's `state` and would open two browsers
          over the app. Google opts out of the disabled dim while Apple is working. */}
      <AppleSignInButton disabled={pending !== null || localBrowserPreview} onPress={() => signIn('apple')} />
      {/* Dimmed only while Google itself is in flight; while Apple is, it keeps its look but is
          disabled for touch and assistive technology. `inFlight` still guards two taps arriving
          before this state commits. See `socialButtonDimmed`. */}
      <ActionButton
        label={pending === 'google' ? 'Opening…' : PROVIDER_LABEL.google}
        disabled={pending !== null || localBrowserPreview}
        dimWhenDisabled={googleDimmed || localBrowserPreview}
        onPress={() => signIn('google')}
      />
      {status && (
        <ThemedText type="small" themeColor="textSecondary" accessibilityLiveRegion="polite">
          {status}
        </ThemedText>
      )}

      {localBrowserPreview && (
        <ThemedText type="small" themeColor="textSecondary">
          This local browser is for UI review. Google and Apple sign-in open from an installed development build.
        </ThemedText>
      )}

      {error && (
        <ThemedText accessibilityRole="alert" themeColor="warning">
          {error}
        </ThemedText>
      )}

      <View style={styles.footnote}>
        <ThemedText type="small" themeColor="textSecondary">
          Not ready to join a squad? Browse the complete fictional demo app first.
        </ThemedText>
      </View>

      <ActionButton
        label="Browse the demo app"
        tone="secondary"
        onPress={() => {
          browseAsGuest();
          router.replace('/');
        }}
      />
      <ActionButton label="Back to entry choices" tone="secondary" onPress={returnToChoices} />

    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { gap: Spacing.two },
  footnote: { paddingTop: Spacing.two },
});
