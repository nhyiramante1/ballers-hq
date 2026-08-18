import type { PlayerSummary, Squad, SquadInvitation } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Screen } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { useTheme } from '@/hooks/use-theme';
import { canLeaveSquad } from '@campus-ball/shared/squad';
import {
  markJoined,
  orderMySquads,
  squadNameRefusal,
  type SquadSearchRow,
} from '@/view-models/squads';

/**
 * Squads — find one, join it, or start one.
 *
 * **This is the surface the product has been missing.** Four routes, four wired client methods
 * and zero screens calling any of them, so membership was only ever something done *to*
 * somebody: everyone lands in the legacy squad by migration and nothing in either app could
 * change that. Mandem FC could not be created from the product, only from the database.
 *
 * **A route rather than a tab, and separate from the squad tab.** That tab is the team sheet —
 * one squad's roster, ordered by reliability, with a deliberate argument behind the ordering.
 * Finding and joining squads is a different job, and folding it in would make the roster share
 * a screen with a search field.
 *
 * ## Leaving, and why the control appears where it does
 *
 * The first version shipped without one on purpose: `leaveSquad` had no guard on the legacy
 * squad, everybody is backfilled onto it, and match visibility runs through squad membership —
 * so leaving would have hidden every match you are not personally on. **CV-67 added the guard,
 * and this adds the control it was holding back.**
 *
 * `canLeaveSquad` is the *same* constant the server refuses on, imported rather than restated.
 * A surface that offered the control on the legacy squad would be offering a refusal, and a
 * client that decided this for itself would be CV-49 again.
 */
export default function SquadsScreen() {
  const api = useMatchApi();
  const theme = useTheme();
  const [mine, setMine] = useState<Squad[]>([]);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SquadSearchRow[]>([]);
  const [searching, setSearching] = useState(false);
  const [newName, setNewName] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [leftNotice, setLeftNotice] = useState<string | null>(null);
  const [invitations, setInvitations] = useState<SquadInvitation[]>([]);
  const [inviteFor, setInviteFor] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<PlayerSummary[]>([]);
  const [invitedNotice, setInvitedNotice] = useState<string | null>(null);

  const loadMine = useCallback(async () => {
    try {
      const [squads, waiting] = await Promise.all([api.listMySquads(), api.listMyInvitations()]);
      setMine(orderMySquads(squads));
      setInvitations(waiting);
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : 'Could not load your squads.');
    }
  }, [api]);

  useEffect(() => { void loadMine(); }, [loadMine]);

  /**
   * Searched on demand rather than as you type. A keystroke-driven search would put a request
   * behind every character against a table nobody has indexed for it, and the alternative —
   * debouncing — is a timing rule this screen would then own and nothing would test.
   */
  const search = useCallback(async () => {
    const term = query.trim();
    if (term === '') return;
    setSearching(true);
    setError(null);
    try {
      setResults(markJoined(await api.searchSquads(term), mine));
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : 'Could not search squads.');
    } finally {
      setSearching(false);
    }
  }, [api, query, mine]);

  const join = useCallback(async (squadId: string) => {
    setPending(true);
    setError(null);
    try {
      await api.joinSquad(squadId);
      // Both lists move: the squad is now yours, and the row it came from must stop offering
      // to join it. Re-marking against the fresh list is cheaper than patching one row and
      // cannot disagree with the server about what you are in.
      const updated = orderMySquads(await api.listMySquads());
      setMine(updated);
      setResults((current) => markJoined(current, updated));
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : 'Could not join that squad.');
    } finally {
      setPending(false);
    }
  }, [api]);

  /**
   * Two taps, because leaving can move somebody else's ball. `leaveSquadOutcomeSchema` exists
   * for exactly that: a match you host transfers to another member or is cancelled, and the
   * person who caused it is entitled to be told which — the same argument CV-57's screen makes
   * about deletion.
   */
  const leave = useCallback(async (squadId: string) => {
    if (leaving !== squadId) { setLeaving(squadId); setError(null); return; }
    setPending(true);
    try {
      const outcome = await api.leaveSquad(squadId);
      const moved = [
        ...outcome.transferred.map((entry) => `${entry.slug} now hosted by ${entry.newHostName}`),
        ...outcome.cancelled.map((entry) => `${entry.slug} was cancelled`),
      ];
      setLeftNotice(moved.length === 0
        ? 'You left. Nothing you were hosting needed moving.'
        : `You left. ${moved.join('. ')}.`);
      setLeaving(null);
      setMine(orderMySquads(await api.listMySquads()));
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : 'Could not leave that squad.');
    } finally {
      setPending(false);
    }
  }, [api, leaving]);

  /**
   * CV-77. Accepting joins; declining records the no. Both lists reload rather than being
   * patched, so the screen cannot disagree with the server about what you are in.
   */
  /**
   * CV-77's other half. **The invite loop did not close** — the service, route and contract entry
   * existed and nothing in either app could send one, so a person could answer an invitation
   * nobody was able to create. Found in review, and the third time tonight a correct
   * implementation was placed where nothing reaches it.
   *
   * Candidates come from `listPlayers`, whose `id` **is** the user id the route wants —
   * `toPlayerSummary` maps `users.id` into it — so picking somebody needs no second lookup.
   */
  const openInvite = useCallback(async (squadId: string) => {
    setInviteFor(squadId);
    setError(null);
    try {
      setCandidates(await api.listPlayers());
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : 'Could not load people to invite.');
    }
  }, [api]);

  const invite = useCallback(async (squadId: string, player: PlayerSummary) => {
    setPending(true);
    setError(null);
    try {
      await api.inviteToSquad(squadId, player.id);
      setInvitedNotice(`Asked ${player.displayName} to join.`);
      setInviteFor(null);
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : 'Could not send that invitation.');
    } finally {
      setPending(false);
    }
  }, [api]);

  const respond = useCallback(async (invitationId: string, accept: boolean) => {
    setPending(true);
    setError(null);
    try {
      await api.respondToInvitation(invitationId, accept);
      await loadMine();
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : 'Could not answer that invitation.');
    } finally {
      setPending(false);
    }
  }, [api, loadMine]);

  const create = useCallback(async () => {
    const refusal = squadNameRefusal(newName);
    if (refusal) { setError(refusal); return; }
    setPending(true);
    setError(null);
    try {
      await api.createSquad({ name: newName.trim() });
      setNewName('');
      await loadMine();
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : 'Could not create that squad.');
    } finally {
      setPending(false);
    }
  }, [api, newName, loadMine]);

  const field = { borderColor: theme.border, color: theme.text };

  return (
    <Screen>
      <ThemedText type="caption" themeColor="primary">SQUADS</ThemedText>
      <ThemedText type="title">Your squads</ThemedText>

      {error && <ThemedText themeColor="warning">{error}</ThemedText>}
      {leftNotice && <ThemedText themeColor="textSecondary">{leftNotice}</ThemedText>}

      {/*
        CV-77. **Above your squads, because it is the only thing here waiting on you.** Everything
        below is browsing; this is a question somebody asked that has not been answered.

        Renders nothing when there are none, which is most of the time — a heading advertising a
        feature you are not using is the stranded-label mistake CV-51's mount already paid for.
      */}
      {invitations.length > 0 && (
        <View style={styles.section}>
          <ThemedText type="section">Invitations</ThemedText>
          {invitations.map((invitation) => (
            <View key={invitation.id} style={styles.section}>
              <ThemedText>{invitation.squad.name}</ThemedText>
              <ThemedText type="caption" themeColor="textSecondary">
                {invitation.invitedByName} asked you to join
              </ThemedText>
              <View style={styles.row}>
                <ActionButton label="Join" disabled={pending}
                  onPress={() => { void respond(invitation.id, true); }} />
                <ActionButton label="No thanks" tone="secondary" disabled={pending}
                  onPress={() => { void respond(invitation.id, false); }} />
              </View>
            </View>
          ))}
        </View>
      )}

      {invitedNotice && <ThemedText themeColor="textSecondary">{invitedNotice}</ThemedText>}
      <View style={styles.section}>
        {mine.length === 0
          ? <ThemedText themeColor="textSecondary">You are not in a squad yet.</ThemedText>
          : mine.map((squad) => (
            <View key={squad.id} style={styles.section}>
              <View style={styles.row}>
                <View>
                  <ThemedText>{squad.name}</ThemedText>
                  <ThemedText type="caption" themeColor="textSecondary">
                    {squad.memberCount} {squad.memberCount === 1 ? 'member' : 'members'}
                  </ThemedText>
                </View>
                <View style={styles.row}>
                  <ActionButton
                    label={inviteFor === squad.id ? 'Close' : 'Invite'}
                    tone="secondary"
                    disabled={pending}
                    onPress={() => {
                      if (inviteFor === squad.id) { setInviteFor(null); return; }
                      void openInvite(squad.id);
                    }}
                  />
                  {/* Absent on the legacy squad — `canLeaveSquad` is the constant the server
                      refuses on, so the control cannot offer what the server would reject. */}
                  {canLeaveSquad(squad) && (
                    <ActionButton
                      label={leaving === squad.id ? 'Tap again to leave' : 'Leave'}
                      tone={leaving === squad.id ? 'warning' : 'secondary'}
                      disabled={pending}
                      onPress={() => { void leave(squad.id); }}
                    />
                  )}
                </View>
              </View>
              {inviteFor === squad.id && (
                candidates.length === 0
                  ? <ThemedText type="caption" themeColor="textSecondary">Nobody to invite yet.</ThemedText>
                  : candidates.map((player) => (
                    <View key={player.id} style={styles.row}>
                      <ThemedText>{player.displayName}</ThemedText>
                      <ActionButton label="Ask" disabled={pending}
                        onPress={() => { void invite(squad.id, player); }} />
                    </View>
                  ))
              )}
            </View>
          ))}
      </View>

      <View style={styles.section}>
        <ThemedText type="section">Find a squad</ThemedText>
        <TextInput
          accessibilityLabel="Search squads"
          autoCapitalize="none"
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={() => { void search(); }}
          returnKeyType="search"
          placeholder="Squad name"
          placeholderTextColor={theme.textSecondary}
          style={[styles.field, field]}
        />
        <ActionButton label={searching ? 'Searching…' : 'Search'} onPress={() => { void search(); }} />
        {results.map((row) => (
          <View key={row.id} style={styles.row}>
            <View>
              <ThemedText>{row.name}</ThemedText>
              <ThemedText type="caption" themeColor="textSecondary">
                {row.memberCount} {row.memberCount === 1 ? 'member' : 'members'}
              </ThemedText>
            </View>
            {row.joined
              ? <ThemedText type="caption" themeColor="textSecondary">Joined</ThemedText>
              : <ActionButton label="Join" disabled={pending} onPress={() => { void join(row.id); }} />}
          </View>
        ))}
      </View>

      <View style={styles.section}>
        <ThemedText type="section">Start a squad</ThemedText>
        <TextInput
          accessibilityLabel="New squad name"
          value={newName}
          onChangeText={setNewName}
          placeholder="Mandem FC"
          placeholderTextColor={theme.textSecondary}
          style={[styles.field, field]}
        />
        <ActionButton label="Create squad" disabled={pending} onPress={() => { void create(); }} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.one },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  field: { borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: 12, paddingVertical: 12 },
});
