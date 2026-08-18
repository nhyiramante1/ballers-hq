import type { PlayerSummary, Squad} from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { PlayerRow } from '@/components/player/player-row';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { createRefreshTracker } from '@/hooks/use-match-refresh';
import { readSelectedSquad, writeSelectedSquad } from '@/lib/selected-squad-store';
import { sortPlayers, squadSummary } from '@/view-models/player';
import { resolveSelectedSquad, showsSquadSwitcher } from '@/view-models/selected-squad';
import { isSignedOut } from '@/view-models/sign-in';

/**
 * The team sheet.
 *
 * Reliability is the squad screen's subject, but it is carried by *order* rather than
 * by labelled sections. An earlier pass grouped players under headings like
 * "SOMETIMES MISSES · 3"; the owner ruled against it on 2026-08-13. Informationally
 * the two headings were symmetric, socially they were not — "always shows" reads as
 * celebration and "sometimes misses" reads as a callout, permanent, in caps, about
 * real friends who all see this screen.
 *
 * Order is the softer carrier of the same fact: legible to anyone looking for it,
 * invisible to anyone who is not, and there is no line to point at. A heading for the
 * top tier alone was rejected for the same reason — everyone beneath it becomes "the
 * ones who did not make it", which is a callout by omission.
 *
 * The summary line counts who always shows rather than just the headcount, mirroring
 * the confirmed-versus-likely distinction the match screens make. It is where the
 * aggregate now lives, and it names nobody.
 */
export default function SquadScreen() {
  const api = useMatchApi();
  const [players, setPlayers] = useState<PlayerSummary[]>([]);
  const [mine, setMine] = useState<Squad[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [switching, setSwitching] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  /**
   * **Decided, not overlooked: a quiet refresh renders nothing.** CV-17 asked for this call
   * and it is mine.
   *
   * The point of CB-26 was that a refresh must not disturb content that is already correct.
   * A spinner on every tab focus reintroduces the disturbance in a smaller form — it fires
   * constantly, usually resolves in milliseconds, and usually changes nothing, so it would
   * train the reader to ignore it. Failure stays visible: an error still renders, and a
   * `401` still routes to sign-in.
   *
   * Tracked anyway, rather than dropped, so this screen keeps the exact shape of
   * `use-matches` — the brief asked for the shared convention, not a local variant of it,
   * and rendering an indicator later becomes one line in a known place.
   */
  const [refreshing, setRefreshing] = useState(false);

  const refreshTracker = useRef(createRefreshTracker());

  const load = useCallback(async () => {
    // CB-26's tracker rather than a second convention of my own. `useFocusEffect` alone
    // fixed staleness and introduced a flicker: every return to this tab set `loading`
    // and cleared a roster that was already correct on screen. Blocking only until the
    // first load succeeds; every later pass is quiet.
    const token = refreshTracker.current.begin();
    setLoading(token.initial);
    setRefreshing(!token.initial);
    setError(null);
    setSignedOut(false);
    try {
      /**
       * **Squads first, then the members of the one selected — CV-79.** The tab used to call
       * `listPlayers()` bare, which returned every registered profile: true while one squad held
       * everybody, and expired the moment a second existed.
       */
      const squads = await api.listMySquads();
      const stored = await readSelectedSquad();
      const selected = resolveSelectedSquad(squads, selectedId ?? stored);
      const loaded = await api.listPlayers(selected?.id);
      if (!refreshTracker.current.markLoaded(token)) return;
      setMine(squads);
      setSelectedId(selected?.id ?? null);
      setPlayers(loaded);
    } catch (cause) {
      if (!refreshTracker.current.isCurrent(token)) return;
      // Separated from every other failure because retrying it cannot work. CB-21 caught
      // that CV-13 answered this for the profile tab and left this screen offering a
      // control that fails identically forever — the shape that commit argued against.
      if (isSignedOut(cause)) {
        setSignedOut(true);
      } else {
        setError(cause instanceof ApiClientError ? cause.message : 'Could not load the squad.');
      }
    } finally {
      if (refreshTracker.current.isCurrent(token)) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [api, selectedId]);

  /**
   * **Written before the reload, not after.** The stored value is what survives a restart, and
   * CV-79's whole persistence point is that an unstored selection lets the tab drift when
   * somebody else joins a squad. Writing first means a crash between the two leaves the choice
   * made rather than half-made.
   */
  const choose = useCallback(async (squadId: string) => {
    setSelectedId(squadId);
    setSwitching(false);
    await writeSelectedSquad(squadId);
  }, []);

  // On focus, not on mount — see the note in `profile.tsx`. This tab is still mounted
  // behind the sign-in screen it sent someone to, so a mount effect never runs again and
  // the "Sign in" state persists after they have. Leaving invalidates work in flight, so
  // a slow response cannot land on a screen the reader has already left.
  useFocusEffect(useCallback(() => {
    void load();
    return () => refreshTracker.current.invalidate();
  }, [load]));

  const selected = mine.find((squad) => squad.id === selectedId) ?? null;
  const roster = sortPlayers(players);

  return (
    <Screen>
      {/*
        **The brand caption stays the brand caption.** It reads "Calvin Ballers" because that is
        the app's name — CV-45's collision made that ambiguous above a roster, and the fix is the
        line below naming the squad rather than removing the brand.
      */}
      <ThemedText type="caption" themeColor="primary">
        CALVIN BALLERS
      </ThemedText>
      <View style={styles.titleRow}>
        {/*
          **The squad's own name, which is the point of CV-79.** The tab used to say "Squad" over
          every registered profile; it now says which squad, and the members below are that
          squad's.
        */}
        <ThemedText type="title">{selected?.name ?? 'Squad'}</ThemedText>
        {/*
          The way into the squad surface, and the reason it is a link rather than a section.
          This screen is the team sheet — one squad's roster, ordered by reliability, with an
          argument behind that ordering. Finding and joining squads is a different job, and
          folding a search field into a roster would make the screen answer two questions at
          once. `/squads` is where membership is managed; this stays the sheet.
        */}
        <ActionButton label="Squads" onPress={() => router.push('/squads' as never)} />
      </View>

      {!loading && !error && !signedOut && (
        <ThemedText themeColor="textSecondary">{squadSummary(players)}</ThemedText>
      )}

      {/*
        **The switcher — CV-79 constraint 3.** Hidden at one squad, which is where everybody is
        today: a control offering a single choice reads as broken rather than as absent, which is
        the stranded-label mistake CV-51's toggle already paid for.

        **Its own block, not a branch inside another**, per §12's reachability rule — a control
        placed inside somebody else's ternary is exactly how CV-72 rendered for nobody.
      */}
      {showsSquadSwitcher(mine) && (
        <View style={styles.switcher}>
          <ActionButton
            label={switching ? 'Close' : 'Switch squad'}
            tone="secondary"
            onPress={() => setSwitching((open) => !open)}
          />
          {switching && mine.map((squad) => (
            <ActionButton
              key={squad.id}
              label={squad.id === selectedId ? `${squad.name} · showing` : squad.name}
              tone="secondary"
              disabled={squad.id === selectedId}
              onPress={() => { void choose(squad.id); }}
            />
          ))}
        </View>
      )}

      {loading && <ThemedText themeColor="textSecondary">Loading players…</ThemedText>}

      {signedOut && (
        <>
          <ThemedText themeColor="textSecondary">
            The squad is who you have actually played with. Sign in to see it.
          </ThemedText>
          <ActionButton label="Sign in" onPress={() => router.push('/sign-in')} />
        </>
      )}

      {error && (
        <>
          <ThemedText themeColor="warning">{error}</ThemedText>
          <ActionButton label="Try again" onPress={load} />
        </>
      )}

      {!loading && !error && !signedOut && players.length === 0 && (
        <ThemedText themeColor="textSecondary">
          Nobody has joined yet. Call a ball and the squad builds itself.
        </ThemedText>
      )}

      {roster.length > 0 && (
        <View style={styles.roster}>
          {roster.map((player) => (
            <PlayerRow key={player.id} player={player} />
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  roster: { gap: Spacing.one, marginTop: Spacing.two },
  switcher: { gap: Spacing.one, marginTop: Spacing.two },
});
