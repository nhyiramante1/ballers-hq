import { APP_SCHEME, SITE_URL } from '@campus-ball/shared/config';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';

/**
 * A diagnostic for the OAuth round trip. **Kept deliberately after CV-15 was resolved.**
 *
 * The original header said to delete this once sign-in worked. The owner's call was to keep
 * anything that could serve a later debug, and this earns it on three counts: it cannot
 * ship (`__DEV__` only), nothing imports it, and **the question it answers recurs.**
 * `APPLE_CLIENT_SECRET` expires every six months with no failing test and no code change —
 * when it lapses, Apple sign-in stops for everyone and the symptom will look exactly like
 * CV-15 did. Sign in with Apple is also still unbuilt in the UI.
 *
 * **It is written for Google specifically** — `provider: 'google'` is hard-coded. If it is
 * ever pointed at Apple, change that rather than reading a Google result as an Apple one.
 *
 * Sign-in failed silently and the silence was the problem. `@better-auth/expo`'s
 * `signIn.social` ends in two bare `return`s — one when `openAuthSessionAsync` does not
 * resolve `success`, one when the returned URL carries no `cookie` parameter — and neither
 * throws, logs, or is observable from our code. So the app can only report "no session"
 * without being able to say which of the two happened, and every fix beyond this point is
 * a guess between two very different causes:
 *
 * - **No `cookie` on the returned URL** → the *server* never attached it, and the fault is
 *   in the callback/trusted-origin handling on `apps/web`.
 * - **A non-`success` result** → the *client* never received the redirect, and the fault is
 *   in the scheme or how the auth session is opened.
 *
 * This screen runs the same two steps by hand and prints what each one produced. It does
 * not import Better Auth: the point is an independent observation of the round trip, not a
 * re-execution of the code under suspicion.
 *
 * **What this instrument cannot distinguish, stated so a reading is not over-trusted.**
 * `openAuthSessionAsync` returns `cancel` both when the person dismisses the browser and
 * when the redirect target we passed does not match what the server actually redirected
 * to. A `cancel` you did not cause is therefore evidence of *either* a dismissal or a
 * redirect-target mismatch — it is not proof the client is at fault. Only `success` with a
 * parameter list is unambiguous.
 *
 * Per Expo SDK 57 docs, `Linking.addEventListener` is deliberately not used here: with
 * `openAuthSessionAsync` it "is not needed and can have side effects" on iOS.
 */

/** Where the auth server lives, mirroring `auth-session-provider.tsx` exactly. */
const BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? SITE_URL;

/** The scheme the app is registered for, and what the server should redirect back to. */
const REDIRECT = `${APP_SCHEME}://`;

export default function SignInTraceScreen() {
  const [lines, setLines] = useState<string[]>([]);
  const [running, setRunning] = useState(false);

  async function run() {
    setRunning(true);
    const log: string[] = [];
    const say = (line: string) => {
      log.push(line);
      setLines([...log]);
    };

    say(`base url: ${BASE_URL}`);
    say(`redirect: ${REDIRECT}`);

    let consentUrl: string;
    try {
      // Step 1 — ask the server to start a social sign-in, exactly as the Expo client does,
      // including the header that tells the server this came from the native app.
      const response = await fetch(`${BASE_URL}/api/auth/sign-in/social`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'expo-origin': REDIRECT },
        body: JSON.stringify({ provider: 'google', callbackURL: '/' }),
      });
      say(`step 1 — sign-in/social: HTTP ${response.status}`);
      const payload: unknown = await response.json();
      const url = (payload as { url?: unknown }).url;
      if (typeof url !== 'string') {
        say(`step 1 FAILED — no consent url in response: ${JSON.stringify(payload).slice(0, 200)}`);
        setRunning(false);
        return;
      }
      consentUrl = url;
      // The consent URL is not a secret, but it is long; the host is the part worth reading.
      say(`step 1 ok — consent host: ${new URL(url).host}`);
    } catch (cause) {
      say(`step 1 THREW — ${cause instanceof Error ? cause.message : String(cause)}`);
      setRunning(false);
      return;
    }

    try {
      // Step 2 — the round trip. This is the call whose result the library discards.
      const result = await WebBrowser.openAuthSessionAsync(consentUrl, REDIRECT);
      say(`step 2 — result.type: ${result.type}`);

      if (result.type !== 'success') {
        say('');
        say('VERDICT: no redirect was captured.');
        say('If you completed Google consent rather than closing the browser, the redirect');
        say('target above does not match what the server actually redirected to — which is');
        say('a server-side finding, not a dismissal.');
        setRunning(false);
        return;
      }

      const parsed = Linking.parse(result.url);
      const params = parsed.queryParams ?? {};
      const keys = Object.keys(params);
      say(`step 2 — returned path: ${parsed.path ?? '(none)'}`);
      say(`step 2 — query keys: ${keys.length ? keys.join(', ') : '(none)'}`);

      // Never print the value. If `cookie` is present it is a live session token, and this
      // screen is read off a phone that may be being shown to someone or screenshotted.
      const cookie = params.cookie;
      const cookieLength = typeof cookie === 'string' ? cookie.length : 0;
      say('');
      if (cookieLength > 0) {
        say(`VERDICT: the server DID attach a cookie (${cookieLength} chars, value not shown).`);
        say('The redirect is fine, so the server is not at fault.');
        say('');
        say('Check in this order, which is the order 2026-08-15 taught:');
        say('1. Does anything ASK for the session after sign-in, and does any mounted');
        say('   screen re-read it? A screen behind sign-in never remounts, and that alone');
        say('   produced a signed-out app for a session that existed the whole time.');
        say('2. Only then look at the storage write.');
      } else {
        say('VERDICT: the redirect came back with NO cookie parameter.');
        say('The server did not attach one. The fault is in the callback / trusted-origin');
        say('handling on apps/web, not in the phone.');
      }
    } catch (cause) {
      say(`step 2 THREW — ${cause instanceof Error ? cause.message : String(cause)}`);
    }
    setRunning(false);
  }

  return (
    <Screen>
      <ThemedText type="section">Sign-in trace</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Temporary CV-15 diagnostic. Runs the real Google round trip and reports which half
        of the flow drops the session. Delete this screen once sign-in works.
      </ThemedText>

      <ActionButton
        label={running ? 'Running…' : 'Run trace'}
        disabled={running}
        onPress={run}
      />

      <ScrollView style={styles.output} contentContainerStyle={styles.outputContent}>
        {lines.map((line, index) => (
          <ThemedText key={`${index}-${line}`} type="small" themeColor="textSecondary">
            {line || ' '}
          </ThemedText>
        ))}
      </ScrollView>

      <ActionButton label="Back" tone="secondary" onPress={() => router.back()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  output: { maxHeight: 380 },
  outputContent: { gap: Spacing.one, paddingVertical: Spacing.two },
});
