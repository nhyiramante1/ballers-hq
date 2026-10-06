import type { SquadSearchResult } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { SquadCrestMark } from '@/components/squad/squad-crest';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { BackButton } from '@/components/ui/back-button';
import { Screen } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { useTheme } from '@/hooks/use-theme';
import { writeSelectedSquad } from '@/lib/selected-squad-store';
import { linkHandle, resolveSquadLink } from '@/lib/share-squad';
import { isSignedOut, sharedLinkSignInHref } from '@/view-models/sign-in';

type LinkState = 'loading' | 'ready' | 'closed' | 'signedOut' | 'failed';

/**
 * **A squad invite link, opened — owner 2026-09-25.** `…/s/{handle}` arrives here from the web page's
 * "Open in the app", from iOS once it knows the path, or from the `realballers://` scheme.
 *
 * **One answer for every squad that is not open.** Private, archived, suspended and unknown handles all
 * land on the same "isn't open" message, because the lookup is `searchSquads` — which already returns
 * only public, active squads — so this screen cannot tell them apart and cannot tell anyone else either.
 * The one exception is a squad the viewer is *already in*, found in their own list: that discloses
 * nothing they do not know, and saying "you're in" beats telling a member their own link is closed.
 */
export default function SquadLinkScreen() {
  const params = useLocalSearchParams<{ handle: string }>();
  const handle = linkHandle(typeof params.handle === 'string' ? params.handle : '');
  const api = useMatchApi();
  const theme = useTheme();
  const [state, setState] = useState<LinkState>('loading');
  const [squad, setSquad] = useState<SquadSearchResult | null>(null);
  const [joined, setJoined] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestGeneration = useRef(0);

  const resolve = useCallback(async () => {
    const generation = ++requestGeneration.current;
    setState('loading');
    setError(null);
    try {
      const mine = await api.listMySquads();
      if (generation !== requestGeneration.current) return;
      const own = mine.find((candidate) => candidate.handle === handle);
      if (own) {
        setSquad({ id: own.id, name: own.name, handle: own.handle, crest: own.crest, memberCount: own.memberCount });
        setJoined(true);
        setState('ready');
        return;
      }
      // A handle longer than search accepts cannot be a real squad; the server would refuse the query.
      const found = handle === '' || handle.length > 40 ? null : resolveSquadLink(handle, await api.searchSquads(handle));
      if (generation !== requestGeneration.current) return;
      setSquad(found);
      setJoined(false);
      setState(found ? 'ready' : 'closed');
    } catch (cause) {
      if (generation !== requestGeneration.current) return;
      setState(isSignedOut(cause) ? 'signedOut' : 'failed');
    }
  }, [api, handle]);

  useFocusEffect(useCallback(() => {
    void resolve();
    return () => { requestGeneration.current += 1; };
  }, [resolve]));

  async function openSquad(squadId: string) {
    await writeSelectedSquad(squadId);
    router.replace('/squad' as never);
  }

  async function join() {
    if (!squad) return;
    setPending(true);
    setError(null);
    try {
      await api.joinSquad(squad.id);
      await openSquad(squad.id);
    } catch (cause) {
      if (isSignedOut(cause)) { setState('signedOut'); return; }
      setError(cause instanceof ApiClientError ? cause.message : 'Could not join that squad.');
    } finally {
      setPending(false);
    }
  }

  return (
    <Screen>
      <BackButton onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />

      {state === 'loading' && <ThemedText themeColor="textSecondary">Finding that squad…</ThemedText>}

      {state === 'ready' && squad && (
        <>
          <View style={[styles.card, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
            <SquadCrestMark name={squad.name} crest={squad.crest} size={64} />
            <View style={styles.copy}>
              <ThemedText type="caption" themeColor="primary">{joined ? "YOU'RE IN" : 'JOIN THIS SQUAD'}</ThemedText>
              <ThemedText type="section" numberOfLines={2}>{squad.name}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {`${squad.memberCount} ${squad.memberCount === 1 ? 'member' : 'members'}`}
              </ThemedText>
            </View>
          </View>
          {joined ? (
            <ActionButton label={`Open ${squad.name}`} onPress={() => { void openSquad(squad.id); }} />
          ) : (
            <>
              <ThemedText themeColor="textSecondary">
                Joining puts you on the squad list. You choose which matches you are in.
              </ThemedText>
              <ActionButton
                label={pending ? 'Joining…' : `Join ${squad.name}`}
                disabled={pending}
                onPress={() => { void join(); }}
              />
            </>
          )}
          {error && <ThemedText accessibilityRole="alert" themeColor="warning">{error}</ThemedText>}
        </>
      )}

      {state === 'closed' && (
        <>
          <ThemedText type="section">This link isn&apos;t open</ThemedText>
          <ThemedText themeColor="textSecondary">
            The squad may be invite only, or no longer taking members. Ask whoever sent it to invite you from
            the app instead.
          </ThemedText>
          <ActionButton label="Join or start a squad" tone="secondary" onPress={() => router.replace('/squads' as never)} />
        </>
      )}

      {state === 'signedOut' && (
        <>
          <ThemedText type="section">Sign in to join</ThemedText>
          <ThemedText themeColor="textSecondary">You will come straight back to this squad afterwards.</ThemedText>
          {/* Pushed, not replaced — the match link learned this: sign-in returns here, and the focus
              effect resolves the link again with the new session. */}
          <ActionButton
            label="Sign in"
            onPress={() => router.push(sharedLinkSignInHref(
              `/s/${encodeURIComponent(handle)}`,
              Platform.OS,
              process.env.EXPO_PUBLIC_WEB_BASE_URL,
            ) as never)}
          />
        </>
      )}

      {state === 'failed' && (
        <>
          <ThemedText themeColor="warning">Could not reach the squad server.</ThemedText>
          <ActionButton label="Try again" tone="secondary" onPress={() => { void resolve(); }} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.three },
  copy: { flex: 1, minWidth: 0, gap: Spacing.half },
});
