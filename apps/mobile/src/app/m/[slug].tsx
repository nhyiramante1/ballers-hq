import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Screen } from '@/components/ui/screen';
import { useMatchApi } from '@/hooks/use-match-api';
import { isSignedOut } from '@/view-models/sign-in';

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
 * internal identifiers. `MatchSummary` has both, so this resolves one to the other through
 * `listMatches` and redirects to the real screen. That needs no contract change and no new
 * endpoint, which is why it is done here rather than raised as a dependency.
 *
 * `replace`, not `push`: this screen is a redirect and has nothing to go back to. Leaving
 * it in the stack would put a spinner behind the match, and back would land on it again.
 */
export default function MatchBySlugScreen() {
  const params = useLocalSearchParams<{ slug: string }>();
  const slug = typeof params.slug === 'string' ? params.slug : '';
  const api = useMatchApi();
  const [state, setState] = useState<'loading' | 'missing' | 'signedOut' | 'failed'>('loading');
  const requestGeneration = useRef(0);

  const resolve = useCallback(async () => {
    const generation = ++requestGeneration.current;
    setState('loading');
    try {
      const match = (await api.listMatches()).find((candidate) => candidate.slug === slug);
      if (generation !== requestGeneration.current) return;
      if (!match) {
        setState('missing');
        return;
      }
      router.replace(`/match/${match.id}` as never);
    } catch (cause) {
      if (generation !== requestGeneration.current) return;
      // Someone can follow a shared link without an account — that is the whole point of
      // the poster — so arriving here signed out is an ordinary path, not an error.
      if (isSignedOut(cause)) setState('signedOut');
      else setState('failed');
    }
  }, [api, slug]);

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
          <ActionButton label="Sign in" onPress={() => router.push('/sign-in')} />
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
