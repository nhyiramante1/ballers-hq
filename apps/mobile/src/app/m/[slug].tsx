import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Screen } from '@/components/ui/screen';
import { useMatchApi } from '@/hooks/use-match-api';
import { isMissingFailure } from '@/view-models/load-failure';
import { isSignedOut, sharedLinkSignInHref } from '@/view-models/sign-in';

/**
 * The landing point for `realballers://m/<slug>`, and the reason that link can carry a
 * match at all.
 *
 * The public poster is the product's front door — it is what gets pasted into a group
 * chat — and its "Open in app" control pointed at the bare scheme, so anyone who already
 * had the app was dropped on the home screen with no idea which match they had tapped.
 * The one piece of information the whole link exists to carry was thrown away at the last
 * step.
 *
 * **Slug rather than id, because the public page only has a slug.** `PublicMatch` carries
 * no `id`, deliberately — the poster is served to strangers and should not hand out
 * internal identifiers. `MatchSummary` has both, so this used to resolve one to the other by
 * scanning `listMatches`.
 *
 * **CB-32 replaced that scan with `getMatchBySlug`.** The scan worked only while every match
 * was visible to everybody. The squads brief requires the opposite — a non-member cannot
 * enumerate a squad's matches — so filtering a list you are not entitled to see returns
 * "missing" for precisely the person a link was shared with. Asking the server the question
 * is a lookup; filtering a list is an answer to a different question that happened to agree.
 *
 * A slug that resolves to nothing now arrives as a thrown `not_found` rather than an empty
 * find, so the catch below distinguishes it from a genuine failure.
 *
 * `replace`, not `push`: this screen is a redirect and has nothing to go back to. Leaving
 * it in the stack would put a spinner behind the match, and back would land on it again.
 */
export default function MatchBySlugScreen() {
  const params = useLocalSearchParams<{
    slug: string;
    checkin?: string;
    omw?: string;
    notcoming?: string;
  }>();
  const slug = typeof params.slug === 'string' ? params.slug : '';
  const api = useMatchApi();
  const [state, setState] = useState<'loading' | 'missing' | 'signedOut' | 'failed'>('loading');
  const requestGeneration = useRef(0);

  const resolve = useCallback(async () => {
    const generation = ++requestGeneration.current;
    setState('loading');
    try {
      const match = await api.getMatchBySlug(slug);
      if (generation !== requestGeneration.current) return;
      /**
       * #273. The three answers on an arrival nudge land here, and only "I'm here" goes somewhere
       * of its own: check-in needs the location screen. "On my way" and "Not coming" are a choice
       * and a confirmation, so they open the match itself with a flag — the screen already holds
       * the roster, the mutation and the house dialog, and a separate screen for each would be two
       * more routes carrying one question apiece.
       */
      const destination = params.checkin === '1' ? `/check-in/${match.id}?action=1`
        : params.omw === '1' ? `/match/${match.id}?omw=1`
        : params.notcoming === '1' ? `/match/${match.id}?notcoming=1`
        : `/match/${match.id}`;
      router.replace(destination as never);
    } catch (cause) {
      if (generation !== requestGeneration.current) return;
      // Someone can follow a shared link without an account — that is the whole point of
      // the poster — so arriving here signed out is an ordinary path, not an error.
      if (isSignedOut(cause)) setState('signedOut');
      // A dead or unshareable link is 'missing', not 'failed': the reader followed a link
      // that no longer goes anywhere, which is a different thing from the app breaking.
      else if (isMissingFailure(cause)) setState('missing');
      else setState('failed');
    }
  }, [api, params.checkin, params.omw, params.notcoming, slug]);

  useFocusEffect(useCallback(() => {
    void resolve();
    return () => { requestGeneration.current += 1; };
  }, [resolve]));

  return (
    <Screen>
      {state === 'loading' && <ThemedText themeColor="textSecondary">Finding that match…</ThemedText>}

      {state === 'signedOut' && (
        <>
          <ThemedText type="section">Sign in to open this match</ThemedText>
          <ThemedText themeColor="textSecondary">
            You can still see it on the web link that brought you here — an account is for
            tapping in yourself.
          </ThemedText>
          {/* Keep this resolver underneath sign-in. On success, sign-in goes back here;
              the focus effect then retries with the newly stored session. Replacing this
              route destroyed the slug and sent the user home after authentication. */}
          <ActionButton
            label="Sign in"
            onPress={() => router.push(sharedLinkSignInHref(
              `/m/${encodeURIComponent(slug)}`,
              Platform.OS,
              process.env.EXPO_PUBLIC_WEB_BASE_URL,
            ) as never)}
          />
        </>
      )}

      {state === 'missing' && (
        <>
          <ThemedText type="section">That match is not on your list</ThemedText>
          {/* Says which of the two true things happened rather than "not found", which
              would read as though the link were broken when it may simply be over. */}
          <ThemedText themeColor="textSecondary">
            It may have finished, been cancelled, or never been shared with this squad.
          </ThemedText>
          <ActionButton label="Back home" tone="secondary" onPress={() => router.replace('/')} />
        </>
      )}

      {state === 'failed' && (
        <>
          <ThemedText themeColor="warning">Could not reach the match server.</ThemedText>
          <ActionButton label="Try again" onPress={resolve} />
        </>
      )}
    </Screen>
  );
}
