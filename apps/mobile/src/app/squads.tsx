import type { PlayerSummary, Squad, SquadInvitation } from '@campus-ball/shared/contract';
import { deviceTimeZone } from '@campus-ball/shared/time';
import { ApiClientError } from '@campus-ball/shared/mock';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import type { SquadCrestChoice } from '@campus-ball/shared/contract';

import { SquadCrestPicker } from '@/components/squad/squad-crest';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Screen } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { useTheme } from '@/hooks/use-theme';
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
  const [newCrest, setNewCrest] = useState<SquadCrestChoice | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [leftNotice, setLeftNotice] = useState<string | null>(null);
  const [invitations, setInvitations] = useState<SquadInvitation[]>([]);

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
      await api.createSquad({ name: newName.trim(), crest: newCrest, timezone: deviceTimeZone() ?? undefined });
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
                  {/*
                    **Invite lived here and was removed — owner's call, 2026-08-24.** It called
                    `listPlayers()` and rendered every account in the system with an Ask button,
                    unfiltered: no search, and no exclusion of people already in the squad, so the
                    obvious tap answered *"They are already in this squad."* It got less usable
                    with every signup.

                    It was never meant to be this. CV-77 built it to close a loop — nothing in
                    either app could send an invitation at all — and once `manage.tsx` grew a real
                    `searchPlayers` panel, this became a strictly worse duplicate that nobody
                    revisited. **Manage is where you administer a squad you are in; this screen is
                    for finding ones you are not.** Removing it loses no capability.
                  */}
                  {/* Absent on the legacy squad — `canLeaveSquad` is the constant the server
                      refuses on, so the control cannot offer what the server would reject. */}
                  {/*
                    **Tones, and a way back out — owner 2026-08-25.**

                    Leaving is amber at rest and red once armed. It used to be `secondary` then
                    `warning`, which said "ordinary control" about the one action here that
                    removes you from a squad, and then said "risk" about the confirmation that
                    actually performs it. Green means live, amber means risk, red means danger —
                    so an armed, irreversible leave is the red case, not the amber one.

                    **The confirmation had no exit**, which is the same trap `manage.tsx` fixed
                    for Remove member: once armed, the only ways out were completing a leave you
                    may have opened by accident, or navigating away. Cancel appears only while
                    armed, so the resting row keeps its single control.
                  */}
                  {leaving === squad.id && (
                    <ActionButton
                      label="Cancel"
                      tone="secondary"
                      disabled={pending}
                      accessibilityLabel={`Cancel leaving ${squad.name}`}
                      onPress={() => setLeaving(null)}
                    />
                  )}
                  <ActionButton
                    label={leaving === squad.id ? 'Tap again to leave' : 'Leave'}
                    tone={leaving === squad.id ? 'danger' : 'warning'}
                    disabled={pending}
                    onPress={() => { void leave(squad.id); }}
                  />
                </View>
              </View>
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
        {/*
          **Offered during creation, never required.** `newCrest` starts null and stays null unless
          somebody taps — a squad made without touching this shows its initials, which is the same
          state every squad that predates crests is in.
        */}
        <SquadCrestPicker
          name={newName.trim() === '' ? 'New squad' : newName}
          value={newCrest}
          onChange={setNewCrest}
          disabled={pending}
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
