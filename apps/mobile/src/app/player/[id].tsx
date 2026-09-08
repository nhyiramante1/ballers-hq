import type { PlayerSummary } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { useLocalSearchParams, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { JerseyCard } from '@/components/player/jersey-card';
import { RatingCrest } from '@/components/player/rating-crest';
import { StatTile } from '@/components/player/stat-tile';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { BackButton } from '@/components/ui/back-button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import {
  badgeLabel,
  punctualityCopy,
  showRateCopy,
  showsReportPlayer,
  type PlayerBlockState,
} from '@/view-models/player';

/**
 * Somebody else's player card — CV-82.
 *
 * **`/api/players/[id]` has been live the whole time and nothing called it.** `routes.player()`
 * was declared in the contract, the server route existed, and there was no client method, no
 * screen, and no control — a declared path with no caller, which is the class §12's reachability
 * rule exists for.
 *
 * **The same facts the Profile tab shows about you, and nothing more.** Rating, position, show
 * rate, punctuality, matches played. No account controls, no theme toggle, no sign-out: those are
 * yours and this is somebody else's. The shared parts come from the same view-model functions the
 * Profile tab uses, so a squadmate's card cannot drift from your own.
 *
 * **`showRateCopy` gets `matchesPlayed` here too — CV-73.** Below three matches it states the
 * record rather than a percentage, because a prior presented as a measurement is no more honest
 * about a squadmate than it was about the owner.
 */
export default function PlayerProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const api = useMatchApi();
  const [player, setPlayer] = useState<PlayerSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [blocking, setBlocking] = useState(false);
  /**
   * **CV-156. Whether this person is already blocked, so the screen can say so.**
   *
   * The profile offered **Block** to somebody you had already blocked, with no blocked list and no
   * way back — `unblockUser` and `listBlocks` both existed on the client and **nothing called
   * either**. That is what read as "blocking does nothing": the mechanism worked and the screen
   * never reflected it.
   *
   * Read rather than assumed. If that read fails, the card remains useful but neither Block nor
   * Unblock renders: presenting an unknown state as either known answer would offer an action that
   * may be a no-op while looking successful.
   */
  const [blockState, setBlockState] = useState<PlayerBlockState>('unknown');

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        /**
         * **CV-156 rework.** These resolve independently on purpose: the card should still render
         * when only the safety-state read fails, but **an unavailable block state must not
         * masquerade as "not blocked"**. Defaulting to false rendered **Block player** at somebody
         * already blocked — and `blockUser` is idempotent, so tapping it returns the existing block
         * and navigates away, leaving them exactly as unable to unblock as before.
         */
        const [loaded, blocks] = await Promise.allSettled([api.getPlayer(id), api.listUserBlocks()]);
        if (!cancelled) {
          if (loaded.status === 'fulfilled') setPlayer(loaded.value);
          else throw loaded.reason;
          setBlockState(blocks.status === 'fulfilled'
            ? (blocks.value.some((block) => block.blockedUserId === id) ? 'blocked' : 'clear')
            : 'unknown');
        }
      } catch (caught) {
        if (!cancelled) {
          setError(caught instanceof ApiClientError ? caught.message : 'Could not load that player.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [api, id]);

  if (loading) {
    return <Screen><ThemedText themeColor="textSecondary">Loading…</ThemedText></Screen>;
  }

  if (!player) {
    return (
      <Screen>
        <BackButton />
        <ThemedText themeColor="warning">{error ?? 'Could not load that player.'}</ThemedText>
      </Screen>
    );
  }

  return (
    <Screen>
      <BackButton />

      {/* The jersey owns the player's name and number. Repeating either in a page heading or
          the crest below makes the card read as though two profile designs were stacked. */}
      <JerseyCard player={player} />
      <RatingCrest player={player} nameShown={false} />
      <ThemedText themeColor="textSecondary">{badgeLabel(player.badge)}</ThemedText>

      <View style={styles.stats}>
        <StatTile label="Turning up" value={showRateCopy(player.showRate, player.matchesPlayed)} />
        <StatTile label="Timing" value={punctualityCopy(player.punctualityMinutes)} />
        <StatTile label="Matches played" value={String(player.matchesPlayed)} />
      </View>

      {/*
        **Snapchat, because it is how this squad actually reaches each other** — the owner asked
        for it on the external card by name.

        **Rendered only when set**, like the shirt number: a labelled empty row advertises a gap
        rather than reporting one. And **this is the field CV-57 nulls on deletion**, so a
        tombstone shows nothing here rather than a handle belonging to somebody who left.
      */}
      {player.snapHandle !== null && (
        <StatTile label="Snapchat" value={player.snapHandle} />
      )}

      <View style={styles.safetyActions}>
        {showsReportPlayer(blockState) && (
          <ActionButton
            label="Report player"
            tone="warning"
            onPress={() => router.push({
              pathname: '/report',
              params: { targetType: 'user', targetId: player.id, label: player.displayName },
            } as never)}
          />
        )}
        {/*
          **One control that names the state you are in, not a pair.** Two buttons would let a
          screen offer Block and Unblock at once, which is the confusion this item exists to end.
          Unblock is not destructive, so it carries the ordinary tone and no confirmation — the
          warning tone and the alert belong to the action that cuts somebody off.
        */}
        {blockState === 'unknown' ? (
          /* Neither control, because either would be a claim about a state we could not read. */
          <ThemedText type="small" themeColor="textSecondary">
            Could not check whether you have blocked this player. Reopen the profile to try again.
          </ThemedText>
        ) : blockState === 'blocked' ? (
          <ActionButton
            label={blocking ? 'Unblocking…' : 'Unblock player'}
            tone="secondary"
            disabled={blocking}
            onPress={() => {
              setBlocking(true);
              void api.unblockUser(player.id)
                .then(() => setBlockState('clear'))
                .catch((cause) => setError(
                  cause instanceof ApiClientError ? cause.message : 'Could not unblock that player.',
                ))
                .finally(() => setBlocking(false));
            }}
          />
        ) : (
        <ActionButton
            label={blocking ? 'Blocking…' : 'Block player'}
            tone="warning"
            disabled={blocking}
            onPress={() => Alert.alert(
              `Block ${player.displayName}?`,
              // CV-165. The old copy promised "you will no longer see each other", which un-excluding
              // makes false in one direction on purpose: they stop seeing you, you keep seeing them
              // so the block stays undoable. Squad invites are the one interaction genuinely refused
              // (`assertDirectInteractionAllowed`); this deliberately does NOT claim notifications
              // stop, because nothing gates them on blocks yet.
              'They will not see you in player search or squad lists, and neither of you can invite the other to a squad. They stay visible to you, so you can unblock them later.',
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Block',
                  style: 'destructive',
                  onPress: () => {
                    setBlocking(true);
                    void api.blockUser(player.id)
                      .then(() => {
                        Alert.alert('Player blocked');
                        router.back();
                      })
                      .catch((cause) => setError(
                        cause instanceof ApiClientError ? cause.message : 'Could not block that player.',
                      ))
                      .finally(() => setBlocking(false));
                  },
                },
              ],
            )}
          />
        )}
        {error && <ThemedText type="small" themeColor="warning">{error}</ThemedText>}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stats: { gap: Spacing.one },
  safetyActions: { gap: Spacing.one, marginTop: Spacing.two },
});
