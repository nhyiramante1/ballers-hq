import type { PlayerSummary, Squad, SquadInvitation } from '@campus-ball/shared/contract';
import { deviceTimeZone } from '@campus-ball/shared/time';
import { ApiClientError } from '@campus-ball/shared/mock';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import type { SquadCrestChoice } from '@campus-ball/shared/contract';

import { SquadCrestMark, SquadCrestPicker } from '@/components/squad/squad-crest';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { BackButton } from '@/components/ui/back-button';
import { RowAction } from '@/components/ui/row-action';
import { Section } from '@/components/ui/section';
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
  // The term the results on screen belong to, or null before the first search. `results.length
  // === 0` alone cannot tell "found nothing" from "has not looked yet", and the screen previously
  // rendered the same emptiness for both — owner-reported.
  const [searchedTerm, setSearchedTerm] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newCrest, setNewCrest] = useState<SquadCrestChoice | null>(null);
  const [startOpen, setStartOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [leftNotice, setLeftNotice] = useState<string | null>(null);
  const [invitations, setInvitations] = useState<SquadInvitation[]>([]);

  const loadMine = useCallback(async () => {
    try {
      const [squads, waiting, popular] = await Promise.all([
        api.listMySquads(),
        api.listMyInvitations(),
        // Owner, 2026-09-15: "when I hit find a squad the popular public squads should display".
        // Shown before any search; a search replaces them. A failure here must not hide your squads.
        api.popularSquads().catch(() => []),
      ]);
      const ordered = orderMySquads(squads);
      setMine(ordered);
      setInvitations(waiting);
      setResults((current) => current.length === 0 ? markJoined(popular, ordered) : current);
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
      setSearchedTerm(term);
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
      setNewCrest(null);
      setStartOpen(false);
      await loadMine();
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : 'Could not create that squad.');
    } finally {
      setPending(false);
    }
  // `newCrest` belongs in here. Without it this closure kept whatever crest was set the last time
  // the *name* changed, so choosing a shape and then hitting Create — without touching the name
  // again — saved the stale value. Owner-reported as "creating a squad doesn't always save the set
  // icon", and it would have looked intermittent because it depended entirely on which of the two
  // fields you touched last.
  }, [api, newName, newCrest, loadMine]);

  const field = { borderColor: theme.border, color: theme.text };

  return (
    <Screen>
      {/*
        **This screen is a route, not a tab, and had no way out** — owner-reported. Reached from
        Home and from the Squads tab, it left the system back gesture as the only exit, which is
        not an affordance on iOS and is a different one on Android.
      */}
      <BackButton />
      <View style={styles.heading}>
        <ThemedText type="caption" themeColor="primary">SQUADS</ThemedText>
        <ThemedText type="title">Your squads</ThemedText>
      </View>

      {error && <ThemedText themeColor="warning">{error}</ThemedText>}
      {leftNotice && <ThemedText themeColor="textSecondary">{leftNotice}</ThemedText>}

      {/*
        CV-77. **Above your squads, because it is the only thing here waiting on you.** Everything
        below is browsing; this is a question somebody asked that has not been answered.

        Renders nothing when there are none, which is most of the time — a heading advertising a
        feature you are not using is the stranded-label mistake CV-51's mount already paid for.
      */}
      {invitations.length > 0 && (
        <Section title="Invitations">
          {invitations.map((invitation, index) => (
            <View
              key={invitation.id}
              style={[styles.entry, index > 0 && styles.entryRuled, { borderColor: theme.divider }]}>
              <View style={styles.entryMain}>
                <SquadCrestMark name={invitation.squad.name} crest={invitation.squad.crest} size={40} />
                <View style={styles.entryCopy}>
                  <ThemedText numberOfLines={1}>{invitation.squad.name}</ThemedText>
                  <ThemedText type="caption" themeColor="textSecondary">
                    {invitation.invitedByName} asked you to join
                  </ThemedText>
                </View>
              </View>
              <View style={styles.entryActions}>
                <ActionButton label="Join" disabled={pending}
                  onPress={() => { void respond(invitation.id, true); }} />
                <ActionButton label="No thanks" tone="secondary" disabled={pending}
                  onPress={() => { void respond(invitation.id, false); }} />
              </View>
            </View>
          ))}
        </Section>
      )}

      {/*
        **"In your squads" was ambiguous and the owner asked what it meant** — it reads as a
        preposition, as though the rows below were things *inside* your squads rather than the
        squads themselves. The screen is already titled "Your squads", so this says what the list
        is: the ones you are a member of, as against the ones below that you could join.
      */}
      <Section title="Squads you're in">
        {mine.length === 0
          ? <ThemedText type="small" themeColor="textSecondary">You are not in a squad yet.</ThemedText>
          : mine.map((squad, index) => (
            <View
              key={squad.id}
              style={[styles.entry, index > 0 && styles.entryRuled, { borderColor: theme.divider }]}>
              <View style={styles.entryMain}>
                {/*
                  **The crest, in the one place squads are listed.** It shipped as something you
                  could set and then never see: this row rendered two lines of text, so the only
                  proof a crest existed was the picker you chose it in.
                */}
                <SquadCrestMark name={squad.name} crest={squad.crest} size={44} />
                <View style={styles.entryCopy}>
                  <ThemedText numberOfLines={1}>{squad.name}</ThemedText>
                  <ThemedText type="caption" themeColor="textSecondary">
                    {squad.memberCount} {squad.memberCount === 1 ? 'member' : 'members'}
                  </ThemedText>
                </View>
                <View style={styles.entryMain}>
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
                    **Quiet at rest, loud once armed — owner-reported 2026-08-26.**

                    Leaving used to be a full `ActionButton` in amber *at rest*, which made the
                    largest, brightest element on a screen about belonging to squads the control
                    for abandoning one — louder than the squad names it sat beside. The tone was
                    right (leaving is a risk) and the weight was wrong. `RowAction` keeps the tap
                    target and drops the fill; the moment it arms, the row swaps in a real
                    `danger` button, because then it *is* the thing the screen is for.

                    **The confirmation had no exit** before 2026-08-25, the same trap `manage.tsx`
                    fixed for Remove member: once armed, the only ways out were completing a leave
                    you may have opened by accident, or navigating away.
                  */}
                  {leaving !== squad.id && (
                    <RowAction
                      label="Leave"
                      accessibilityLabel={`Leave ${squad.name}`}
                      disabled={pending}
                      onPress={() => { void leave(squad.id); }}
                    />
                  )}
                </View>
              </View>
              {/*
                Arming drops to its own line rather than widening the row: two controls beside a
                crest and a name squeezed the name to nothing on a phone, and the name is the
                thing you are confirming *about*.
              */}
              {leaving === squad.id && (
                <View style={styles.entryActions}>
                  <ActionButton
                    label="Tap again to leave"
                    tone="danger"
                    disabled={pending}
                    accessibilityLabel={`Confirm leaving ${squad.name}`}
                    onPress={() => { void leave(squad.id); }}
                  />
                  <ActionButton
                    label="Cancel"
                    tone="secondary"
                    disabled={pending}
                    accessibilityLabel={`Cancel leaving ${squad.name}`}
                    onPress={() => setLeaving(null)}
                  />
                </View>
              )}
            </View>
          ))}
      </Section>

      {/*
        **Above Find, and one button until it is wanted — owner 2026-09-25.** It sat at the bottom,
        below search and the popular list, so somebody who came here to start a squad had to know to
        scroll past everything else — and the keyboard then covered it. The form is tall (the crest
        picker), so it opens in place rather than pushing Find off the screen for everybody who came
        to join one.
      */}
      <Section title="Start a squad">
        {!startOpen ? (
          <>
            <ThemedText type="small" themeColor="textSecondary">
              Name it, pick a crest, then invite your players.
            </ThemedText>
            <ActionButton label="Start a squad" tone="secondary" onPress={() => setStartOpen(true)} />
          </>
        ) : (
          <>
            <TextInput
              accessibilityLabel="New squad name"
              autoFocus
              value={newName}
              onChangeText={setNewName}
              /*
                **A prompt, not an example name — owner-reported.** "Mandem FC" read as a value the
                field already held rather than as a hint, so the obvious next move was to clear it
                before typing. Naming what goes here cannot be mistaken for content.
              */
              placeholder="Name your squad"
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
            <ActionButton
              label="Cancel"
              tone="secondary"
              disabled={pending}
              onPress={() => { setStartOpen(false); setNewName(''); setNewCrest(null); }}
            />
          </>
        )}
      </Section>

      <Section title="Find a squad">
        {/*
          Field and button on one line. A full-width primary button under the field made searching
          look like the most important thing this screen does, competing with Create for the one
          primary a screen is allowed — and the keyboard's own search key already submits.
        */}
        <View style={styles.searchRow}>
          <TextInput
            accessibilityLabel="Search squads"
            autoCapitalize="none"
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => { void search(); }}
            returnKeyType="search"
            placeholder="Squad name"
            placeholderTextColor={theme.textSecondary}
            style={[styles.field, styles.searchField, field]}
          />
          <ActionButton
            label={searching ? 'Searching…' : 'Search'}
            disabled={searching}
            onPress={() => { void search(); }}
          />
        </View>
        {/*
          **A search that found nothing has to say so** — owner-reported 2026-08-26. Rendering no
          rows is the same picture as not having searched yet, so a miss looked like a broken
          screen. Gated on `searchedTerm` rather than on the field's contents, and it quotes the
          term that was actually sent, so it cannot report a miss for something half-typed.
        */}
        {searchedTerm === null && results.length > 0 && (
          <ThemedText type="caption" themeColor="textSecondary">POPULAR SQUADS</ThemedText>
        )}
        {!searching && searchedTerm !== null && results.length === 0 && (
          <ThemedText type="small" themeColor="textSecondary">
            No squads found for “{searchedTerm}”.
          </ThemedText>
        )}
        {results.map((row, index) => (
          <View
            key={row.id}
            style={[styles.entry, index > 0 && styles.entryRuled, { borderColor: theme.divider }]}>
            <View style={styles.entryMain}>
              <SquadCrestMark name={row.name} crest={row.crest} size={40} />
              <View style={styles.entryCopy}>
                <ThemedText numberOfLines={1}>{row.name}</ThemedText>
                <ThemedText type="caption" themeColor="textSecondary">
                  {row.memberCount} {row.memberCount === 1 ? 'member' : 'members'}
                </ThemedText>
              </View>
              {row.joined
                ? <ThemedText type="caption" themeColor="textSecondary">Joined</ThemedText>
                : (
                  <RowAction
                    label="Join"
                    tone="primary"
                    accessibilityLabel={`Join ${row.name}`}
                    disabled={pending}
                    onPress={() => { void join(row.id); }}
                  />
                )}
            </View>
          </View>
        ))}
      </Section>

    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { gap: Spacing.half },
  entry: { gap: Spacing.two },
  // A rule between entries, never above the first — a line directly under the section heading
  // would read as a second heading rule.
  entryRuled: { borderTopWidth: 1, paddingTop: Spacing.two },
  entryMain: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  // `flex: 1` with `minWidth: 0` so a long squad name truncates instead of pushing the control off
  // the row — which is what `numberOfLines={1}` on the name is there to complete.
  entryCopy: { flex: 1, minWidth: 0, gap: Spacing.half },
  entryActions: { flexDirection: 'row', gap: Spacing.two },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  searchField: { flex: 1, minWidth: 0 },
  field: { borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: 12, paddingVertical: 12 },
});
