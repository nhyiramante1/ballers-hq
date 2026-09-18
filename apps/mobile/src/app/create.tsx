import type { RoleKind, TeamMode } from '@campus-ball/shared';
import { LOCALE, TIMEZONE } from '@campus-ball/shared/config';
import type { Squad, Venue } from '@campus-ball/shared/contract';
import { createMatchInput, createSquadMatchInput } from '@campus-ball/shared/contract';
import type { SquadSearchResult } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { SquadCrestMark } from '@/components/squad/squad-crest';
import { SquadSelector } from '@/components/squad/squad-selector';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Screen } from '@/components/ui/screen';
import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { readSelectedSquad, writeSelectedSquad } from '@/lib/selected-squad-store';
import { useTheme } from '@/hooks/use-theme';
import { defaultKickoffParts, kickoffIsoFromParts, type KickoffParts } from '@/view-models/match';
import { KickoffPicker } from '@/components/create/kickoff-picker';
import { ResourceRetry } from '@/components/create/resource-retry';
import { OpponentRows } from '@/components/create/opponent-rows';
import { resolveCreateSquad } from '@/view-models/selected-squad';
import { isSignedOut } from '@/view-models/sign-in';
import { opponentAfterSquadChange, opponentChoices, squadChangeClearedOpponent } from '@/view-models/opponent-choice';

const roleOptions: RoleKind[] = ['ball', 'cones', 'bibs'];

/**
 * "Ends around 5:30 PM", or an empty string when the inputs are not yet a real time.
 *
 * Deliberately silent rather than showing an error: the kickoff fields have their own
 * validation, and a second complaint about the same half-typed input is noise.
 */
function matchEndsLabel(kickoff: KickoffParts, durationText: string, timeZone: string): string {
  const kickoffAt = kickoffIsoFromParts(kickoff, timeZone);
  const minutes = Number(durationText);
  if (kickoffAt === null || !Number.isInteger(minutes) || minutes <= 0) return '';
  const ends = new Date(new Date(kickoffAt).getTime() + minutes * 60_000);
  const time = new Intl.DateTimeFormat(LOCALE, {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: TIMEZONE,
  }).format(ends);
  return `Ends around ${time} · check-in closes then`;
}

export default function CreateMatchScreen() {
  const params = useLocalSearchParams<{ squadId?: string }>();
  const requestedSquadId = typeof params.squadId === 'string' ? params.squadId : null;
  const api = useMatchApi();
  const theme = useTheme();
  const [venues, setVenues] = useState<Venue[]>([]);
  const [venueId, setVenueId] = useState<string | null>(null);
  const [venuesFailed, setVenuesFailed] = useState(false);
  const [venuesLoading, setVenuesLoading] = useState(true);
  const [squads, setSquads] = useState<Squad[]>([]);
  const [squadId, setSquadId] = useState<string | null>(null);
  const [squadsFailed, setSquadsFailed] = useState(false);
  const [squadsLoading, setSquadsLoading] = useState(true);
  // Wall-clock parts, not a `Date`. A carrier whose local fields meant squad time was the
  // cause of three separate defects in the withdrawn first attempt.
  // The shared default seeds the SUGGESTION only -- the squad list has not loaded yet, and the
  // conversion that actually stores an instant uses the selected squad zone at submit. Residual,
  // named rather than hidden: near midnight a squad many hours away can be offered the wrong
  // “today” until the host looks at the field, which is visible and editable.
  const [kickoffAt, setKickoffAt] = useState(() => defaultKickoffParts(TIMEZONE));
  const [durationMin, setDurationMin] = useState('90');
  const [minPlayers, setMinPlayers] = useState('10');
  const [maxPlayers, setMaxPlayers] = useState('14');
  const [teamMode, setTeamMode] = useState<TeamMode>('none');
  /**
   * **CV-185. Who you are playing, asked once, before anything else on the form.**
   *
   * An in-squad match and a challenge are the same match everywhere except here, so the choice sits
   * at the top and changes as little as possible below it: with an opponent chosen, sides are the
   * two squads, which is why the Teams control disappears rather than being disabled — there is no
   * decision left to grey out.
   */
  const [opponent, setOpponent] = useState<SquadSearchResult | null>(null);
  const [againstSquad, setAgainstSquad] = useState(false);
  const [offApp, setOffApp] = useState(false);
  const [opponentName, setOpponentName] = useState('');
  const [opponentQuery, setOpponentQuery] = useState('');
  const [opponentResults, setOpponentResults] = useState<SquadSearchResult[]>([]);
  const [opponentSearching, setOpponentSearching] = useState(false);
  const [opponentCleared, setOpponentCleared] = useState(false);
  const [requiredRoles, setRequiredRoles] = useState<RoleKind[]>(['ball']);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [issues, setIssues] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const venueRequestGeneration = useRef(0);
  const squadRequestGeneration = useRef(0);
  const opponentRequestGeneration = useRef(0);

  const fieldStyle = [styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundElement }];
  // Shown under the duration field. Check-in closes at kickoff + this, and CB-6 marks a
  // confirmed player who never checked in as no_show at the same moment — so a wrong
  // duration does not just mislabel the match, it marks people absent who were still
  // playing. Showing the resulting end time makes that consequence visible up front.
  /**
   * The clock the host is typing in: the selected squad's, not the device's.
   *
   * Falls back to the shared default only while no squad is selected yet, which is a state the
   * submit path refuses anyway. Derived once so the preview label and the stored instant cannot
   * disagree about which zone the entered time meant.
   */
  const homeSquad = squads.find((squad) => squad.id === squadId) ?? null;
  const homeSquadName = homeSquad?.name ?? 'Your squad';
  const homeSquadCrest = homeSquad?.crest ?? null;
  const createTimeZone = squads.find((squad) => squad.id === squadId)?.timezone ?? TIMEZONE;
  const endsAtLabel = matchEndsLabel(kickoffAt, durationMin, createTimeZone);

  const toggleRole = (role: RoleKind) => setRequiredRoles((current) => current.includes(role) ? current.filter((item) => item !== role) : [...current, role]);

  // No default is pre-selected. The venue decides where people physically go and which
  // check-in radius applies, and the three sit 300m to several miles apart — a silently
  // pre-filled one is the field a host is most likely to skim past and get wrong.
  const loadVenues = useCallback(() => {
    const generation = ++venueRequestGeneration.current;
    setVenuesLoading(true);
    setVenuesFailed(false);
    api.listVenues().then(
      (result) => {
        if (generation !== venueRequestGeneration.current) return;
        setVenues(result);
        setVenuesLoading(false);
      },
      () => {
        if (generation !== venueRequestGeneration.current) return;
        setVenuesFailed(true);
        setVenuesLoading(false);
      },
    );
  }, [api]);

  const loadSquads = useCallback(() => {
    const generation = ++squadRequestGeneration.current;
    setSquadsLoading(true);
    setSquadsFailed(false);
    Promise.all([api.listMySquads(), readSelectedSquad()]).then(
      ([mine, stored]) => {
        if (generation !== squadRequestGeneration.current) return;
        setSquads(mine);
        setSquadId((current) => resolveCreateSquad(mine, requestedSquadId, current, stored)?.id ?? null);
        setSquadsLoading(false);
      },
      () => {
        if (generation !== squadRequestGeneration.current) return;
        setSquadsFailed(true);
        setSquadsLoading(false);
      },
    );
  }, [api, requestedSquadId]);

  useEffect(() => {
    loadVenues();
    loadSquads();
    return () => {
      venueRequestGeneration.current += 1;
      squadRequestGeneration.current += 1;
      opponentRequestGeneration.current += 1;
    };
  }, [loadSquads, loadVenues]);

  const chooseSquad = useCallback((nextSquadId: string) => {
    opponentRequestGeneration.current += 1;
    setSquadId(nextSquadId);
    setOpponentResults([]);
    setOpponentQuery('');
    void writeSelectedSquad(nextSquadId);
    /**
     * **A squad cannot challenge itself, and the owner reached that state in a minute — CV-185.**
     *
     * Pick an opponent, then change your own squad to that same squad: the header read
     * "Eastside United vs Eastside United" and the only thing that objected was the server, at the
     * end, with "Opponent squad not found". The opponent was filtered against the squad selected
     * **at search time**, so changing squads afterwards left a selection nothing rechecked.
     *
     * Cleared here rather than refused at submit, because the person is mid-form and the fix is
     * "pick someone else", not "undo what you just did".
     */
    setOpponent((current) => {
      if (squadChangeClearedOpponent(current, nextSquadId)) setOpponentCleared(true);
      return opponentAfterSquadChange(current, nextSquadId);
    });
  }, []);

  const loadOpponentChoices = useCallback(async (query: string) => {
    setOpponentQuery(query);
    const generation = ++opponentRequestGeneration.current;
    if (squadId === null) {
      setOpponentResults([]);
      return;
    }
    setOpponentSearching(true);
    try {
      const found = await opponentChoices(api, squadId, query);
      if (generation !== opponentRequestGeneration.current) return;
      setOpponentResults([...found]);
    } catch {
      if (generation !== opponentRequestGeneration.current) return;
      setOpponentResults([]);
    } finally {
      if (generation === opponentRequestGeneration.current) setOpponentSearching(false);
    }
  }, [api, squadId]);

  useEffect(() => {
    if (againstSquad && opponent === null && opponentQuery.trim() === '') {
      void loadOpponentChoices('');
    }
  }, [againstSquad, loadOpponentChoices, opponent, opponentQuery]);

  async function submit() {
    setServerError(null);
    setSignedOut(false);
    if (squadId === null) {
      setIssues({ squadId: 'Pick which squad is playing.' });
      return;
    }
    if (venueId === null) {
      setIssues({ venueId: 'Pick where you are playing.' });
      return;
    }
    /**
     * **Still a failure path, and it is not about typing.** A picker cannot offer February
     * 30th, but it can offer an hour the squad's zone skips at the spring change — 02:30 on
     * 8 March 2026 does not exist in Detroit. `kickoffIsoFromParts` refuses it rather than
     * silently scheduling 01:30, so this message survives with different words.
     */
    const kickoffIsoValue = kickoffIsoFromParts(kickoffAt, createTimeZone);
    if (kickoffIsoValue === null) {
      setIssues({ kickoffAt: 'That time does not exist on that day. Pick another.' });
      return;
    }
    const duration = Number(durationMin);
    if (!Number.isInteger(duration) || duration <= 0) {
      setIssues({ durationMin: 'Match length must be a whole number of minutes.' });
      return;
    }
    const maximum = maxPlayers.trim() === '' ? null : Number(maxPlayers);
    const minimum = Number(minPlayers);
    if (maximum !== null && maximum < minimum) {
      setIssues({ maxPlayers: 'Maximum players cannot be lower than players to lock.' });
      return;
    }
    if (againstSquad && opponent === null) {
      setIssues({ awaySquadId: 'Pick the squad you are playing.' });
      return;
    }
    const shared = { venueId, kickoffAt: kickoffIsoValue, durationMin: duration, minPlayers: minimum, maxPlayers: maximum, requiredRoles, title: againstSquad || title.trim() === '' ? null : title.trim(), notes: notes.trim() === '' ? null : notes.trim() };
    if (againstSquad && opponent !== null) {
      /**
       * **Sides are the two squads, so `teamMode` is `none`** — the wire carries no new value for a
       * squad match, which is what keeps an older build able to read one.
       */
      const challenge = createSquadMatchInput.safeParse({ ...shared, teamMode: 'none', homeSquadId: squadId, awaySquadId: opponent.id });
      if (!challenge.success) {
        const nextIssues: Record<string, string> = {};
        for (const issue of challenge.error.issues) nextIssues[String(issue.path[0] ?? 'form')] ??= issue.message;
        setIssues(nextIssues);
        return;
      }
      setIssues({});
      setPending(true);
      try {
        const match = await api.createSquadMatch(challenge.data);
        router.replace(`/match/${match.id}` as never);
      } catch (cause) {
        if (isSignedOut(cause)) setSignedOut(true);
        else setServerError(cause instanceof ApiClientError ? cause.message : 'Could not call this match.');
      } finally {
        setPending(false);
      }
      return;
    }
    const parsed = createMatchInput.safeParse({ squadId, venueId, kickoffAt: kickoffIsoValue, durationMin: duration, minPlayers: minimum, maxPlayers: maximum, teamMode, requiredRoles, opponentName: offApp ? opponentName : null, title: title.trim() === '' ? null : title.trim(), notes: notes.trim() === '' ? null : notes.trim() });
    if (!parsed.success) {
      const nextIssues: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        nextIssues[key] ??= issue.message;
      }
      setIssues(nextIssues);
      return;
    }
    setIssues({});
    setPending(true);
    try {
      const match = await api.createMatch(parsed.data);
      router.replace(`/match/${match.id}` as never);
    } catch (cause) {
      // A session can expire while a long form is being filled in, and "Could not create
      // this match" plus a button that submits it again is a loop with no exit. Signing
      // in is the only thing that changes the outcome, so it is what gets offered.
      if (isSignedOut(cause)) setSignedOut(true);
      else setServerError(cause instanceof ApiClientError ? cause.message : 'Could not create this match.');
    } finally {
      setPending(false);
    }
  }

  return (
    <Screen presentedAsModal>
      {/* Outlined, it read as absent on a dark form; the owner asked for the warning tone. */}
      <ActionButton label="Cancel" tone="warning" onPress={() => router.back()} />
      <ThemedText type="caption" themeColor="primary">CALL A BALL</ThemedText>
      {/*
        **CV-185. The page names what is being created, live — the owner's note.**

        Until an opponent is chosen this is "New match". After, it is the matchup itself, in the
        same shape the match page and every card now use, so the thing being made is named the way
        the thing made will be.
      */}
      {opponent === null || !againstSquad ? (
        <ThemedText type="title">New match</ThemedText>
      ) : (
        <View style={styles.matchup}>
          <View style={styles.matchupSide}>
            <SquadCrestMark name={homeSquadName} crest={homeSquadCrest} size={34} />
            <ThemedText type="section" numberOfLines={2}>{homeSquadName}</ThemedText>
          </View>
          <ThemedText type="caption" themeColor="textSecondary">VS</ThemedText>
          <View style={styles.matchupSide}>
            <SquadCrestMark name={opponent.name} crest={opponent.crest} size={34} />
            <ThemedText type="section" numberOfLines={2}>{opponent.name}</ThemedText>
          </View>
        </View>
      )}
      <Field label="My squad" error={issues.squadId}>
        {squadsFailed ? (
          <>
            <ThemedText themeColor="warning">Could not load your squads.</ThemedText>
            <ResourceRetry
              slot="squads"
              squadsFailed={squadsFailed}
              venuesFailed={venuesFailed}
              onRetrySquads={loadSquads}
              onRetryVenues={loadVenues}
            />
          </>
        ) : squadsLoading ? (
          <ThemedText themeColor="textSecondary">Loading squads…</ThemedText>
        ) : squads.length === 0 ? (
          <ThemedText themeColor="warning">Join a squad before calling a ball.</ThemedText>
        ) : (
          /*
            **CV-79's one-squad rule is deliberately NOT applied here**, and that is a decision
            rather than an oversight.
            On the Squad tab the squad is the screen's subject, so a switcher offering one choice
            is a stranded control. Here it is the only thing naming **which squad this ball is
            for**, and that decides who gets notified. Hiding it at one squad would remove
            information rather than a useless control.
            If this ever grows a static "calling a ball for X" line, the switcher can hide behind
            `showsSquadSwitcher` here too — but not before.
          */
          <SquadSelector
            squads={squads}
            selectedId={squadId}
            onSelect={chooseSquad}
          />
        )}
      </Field>
      {/*
        **CV-185. Asked right after the squad, and given its own block — the owner's note.**

        It was a pill row below the venue, which read as one more setting. It is not: it decides
        whether this is the match this app has always called or a challenge, and everything below
        changes meaning with it. So it sits where the answer is still cheap to change, directly under
        the squad it is asked about, in a block big enough to be a decision.
      */}
      <Field label="Who are you playing" error={issues.awaySquadId}>
        <View style={styles.opponentChoices}>
          <OpponentChoice
            title="Just us"
            detail="Your squad, split into sides."
            selected={!againstSquad && !offApp}
            onPress={() => { setAgainstSquad(false); setOffApp(false); setOpponent(null); }}
          />
          <OpponentChoice
            title="Another squad"
            detail="Challenge a squad. They pick their own side."
            selected={againstSquad}
            onPress={() => { setAgainstSquad(true); setOffApp(false); }}
          />
          <OpponentChoice
            title="Squad not on the app"
            detail="Name your opponent. Your squad keeps its usual match activity."
            selected={offApp}
            onPress={() => { setAgainstSquad(false); setOffApp(true); setOpponent(null); }}
          />
        </View>
      </Field>

      {offApp && (
        <Field label="Opponent name" error={issues.opponentName}>
          <TextInput accessibilityLabel="Opponent name" style={fieldStyle} value={opponentName} onChangeText={setOpponentName} maxLength={60} placeholder="e.g. Northside FC" placeholderTextColor={theme.textSecondary} />
          <ThemedText type="caption" themeColor="textSecondary">
            No invitation or away roster. This match does not count toward squad records or strength.
          </ThemedText>
        </Field>
      )}
      {againstSquad && (
        <Field label="Opponent" error={issues.awaySquadId}>
          {opponent === null ? (
            <>
              <TextInput
                style={fieldStyle}
                placeholder="Search public squads"
                placeholderTextColor={theme.textSecondary}
                autoCorrect={false}
                value={opponentQuery}
                onFocus={() => {
                  if (opponentQuery.trim() === '' && opponentResults.length === 0) {
                    void loadOpponentChoices('');
                  }
                }}
                onChangeText={(text) => { void loadOpponentChoices(text); }}
              />
              {opponentSearching && <ThemedText type="caption" themeColor="textSecondary">Searching…</ThemedText>}
              {!opponentSearching && opponentQuery.trim().length >= 2 && opponentResults.length === 0 && (
                <ThemedText type="caption" themeColor="textSecondary">
                  No public squad by that name. Private squads do not appear here.
                </ThemedText>
              )}
              <OpponentRows
                rows={opponentResults}
                onSelect={(squad) => {
                  setOpponent(squad);
                  setOpponentResults([]);
                  setOpponentQuery('');
                  setOpponentCleared(false);
                }}
              />
              {opponentCleared && (
                <ThemedText type="caption" themeColor="warning">
                  That was the squad you picked as the opponent. A squad cannot play itself, so pick
                  another to challenge.
                </ThemedText>
              )}
              {/* Said once, while it is still being decided — it is why a challenge feels different to call. */}
              <ThemedText type="caption" themeColor="textSecondary">
                They have to accept before the match can lock. Your squad can fill up meanwhile.
              </ThemedText>
            </>
          ) : (
            /*
              **Chosen, so this stops repeating the header and becomes a control.**

              The matchup is the page title now; a block restating it below would put the same fact
              on screen twice and make neither authoritative. This is the row pattern the Squad
              field already uses — crest, name, count, Change — so the only thing it adds is the way
              to change your mind.
            */
            <Pressable
              accessibilityRole="button"
              onPress={() => setOpponent(null)}
              style={[styles.venue, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
              <View style={styles.opponentRow}>
                <SquadCrestMark name={opponent.name} crest={opponent.crest} size={36} />
                <View style={styles.opponentCopy}>
                  <ThemedText>{opponent.name}</ThemedText>
                  <ThemedText type="caption" themeColor="textSecondary">{opponent.memberCount} members</ThemedText>
                </View>
                <ThemedText type="caption" themeColor="primary">Change</ThemedText>
              </View>
            </Pressable>
          )}
        </Field>
      )}

      <Field label="Venue" error={issues.venueId}>
        {venuesFailed ? (
          // Was a sentence saying "try again in a moment" with nothing to try it with —
          // and the venue is required, so the whole form was unusable from there.
          <>
            <ThemedText themeColor="warning">Could not load the pitches.</ThemedText>
            <ResourceRetry
              slot="venues"
              squadsFailed={squadsFailed}
              venuesFailed={venuesFailed}
              onRetrySquads={loadSquads}
              onRetryVenues={loadVenues}
            />
          </>
        ) : venuesLoading ? (
          <ThemedText themeColor="textSecondary">Loading pitches…</ThemedText>
        ) : venues.length === 0 ? (
          // Distinguished from loading, which it used to be indistinguishable from: an
          // empty successful response rendered "Loading venues…" forever, so a real
          // configuration problem looked like a slow network.
          <ThemedText themeColor="warning">
            No pitches are set up yet, so there is nowhere to call a ball.
          </ThemedText>
        ) : (
          <View accessibilityRole="radiogroup" style={styles.venues}>
            {venues.map((venue) => (
              <VenueChoice
                key={venue.id}
                venue={venue}
                selected={venue.id === venueId}
                onPress={() => setVenueId(venue.id)}
              />
            ))}
          </View>
        )}
      </Field>
      {/*
        CV-50. One picker pair writing wall-clock parts, replacing two text fields that had to
        be reassembled. The reassembly was the defect source: CV-49's two incompatible parsers
        and CV-48's doubled error both existed only because a person could type a non-instant.

        `Local time` stays. It names the zone the value means — the squad's, not the phone's —
        which is worth saying precisely because a picker shows the device's own numbers.
      */}
      <Field label="Kickoff">
        <KickoffPicker value={kickoffAt} onChange={setKickoffAt} timeZone={createTimeZone} />
      </Field>
      {!againstSquad && <Field label="Match title (optional)" error={issues.title}><TextInput accessibilityLabel="Match title" value={title} onChangeText={setTitle} maxLength={60} placeholder="e.g. Friday under the lights" placeholderTextColor={theme.textSecondary} style={fieldStyle} /></Field>}
      <ThemedText type="caption" themeColor="textSecondary">Local time</ThemedText>
      {issues.kickoffAt ? <ThemedText type="caption" themeColor="warning">{issues.kickoffAt}</ThemedText> : null}
      <Field label="Match length (minutes)" error={issues.durationMin}>
        <TextInput accessibilityLabel="Match length in minutes" keyboardType="number-pad" value={durationMin} onChangeText={setDurationMin} style={fieldStyle} />
        <ThemedText type="caption" themeColor="textSecondary">{endsAtLabel}</ThemedText>
      </Field>
      <View style={styles.twoColumns}><Field label="Players to lock" side error={issues.minPlayers}><TextInput accessibilityLabel="Players to lock" keyboardType="number-pad" value={minPlayers} onChangeText={setMinPlayers} style={fieldStyle} /></Field><Field label="Maximum (optional)" side error={issues.maxPlayers}><TextInput accessibilityLabel="Maximum players" keyboardType="number-pad" value={maxPlayers} onChangeText={setMaxPlayers} style={fieldStyle} /></Field></View>
      {!againstSquad && <Field label="Teams" error={issues.teamMode}><View style={styles.options}>{(['none', 'draft', 'auto'] as TeamMode[]).map((mode) => <Choice key={mode} label={mode} selected={teamMode === mode} onPress={() => setTeamMode(mode)} />)}</View></Field>}
      <Field label="Required roles" error={issues.requiredRoles}><View style={styles.options}>{roleOptions.map((role) => <Choice key={role} label={role} selected={requiredRoles.includes(role)} onPress={() => toggleRole(role)} />)}</View></Field>
      <Field label="Notes (optional)" error={issues.notes}><TextInput accessibilityLabel="Match notes" multiline value={notes} onChangeText={setNotes} style={[fieldStyle, styles.notes]} /></Field>
      {signedOut && (
        <>
          <ThemedText themeColor="textSecondary">
            Your session ended while you were filling this in. Sign in and the ball is one tap away.
          </ThemedText>
          <ActionButton label="Sign in" onPress={() => router.push('/sign-in')} />
        </>
      )}
      {serverError && <ThemedText themeColor="warning">{serverError}</ThemedText>}
      {!squadsFailed && !venuesFailed && (
        <ActionButton label={pending ? 'Calling ball…' : 'Call the ball'} disabled={pending} onPress={submit} />
      )}
    </Screen>
  );
}

/**
 * `side` is for a field sharing a row with another one.
 *
 * `flex: 1` was previously unconditional, which made it do two different jobs depending
 * on the parent's direction. Inside `twoColumns` it correctly splits the width; on a
 * stacked field it made the field share the *column's height*, so the venue list — the
 * only field taller than one line — squeezed the kickoff inputs beneath it.
 *
 * The fix is to separate the two uses rather than cap the venue list's height. A fixed
 * height would break again the first time a fourth venue is added, which is precisely
 * the failure mode that produced this bug.
 */
function Field({ label, error, side = false, children }: { label: string; error?: string; side?: boolean; children: React.ReactNode }) {
  return <View style={[styles.field, side && styles.fieldSide]}><ThemedText type="label">{label}</ThemedText>{children}{error && <ThemedText type="caption" themeColor="warning">{error}</ThemedText>}</View>;
}

/**
 * Venues get full-width rows rather than the pill treatment the other options use.
 *
 * A venue is not the same class of choice as "draft teams" or "bring bibs" — it is the
 * one field that sends people to a physical place, and picking the wrong one sends the
 * squad to the wrong side of Grand Rapids. So it gets the area line beneath the name,
 * and the name is set at body size rather than in `caption`, which uppercases: a pitch
 * has a proper name and `PHI CHI FIELD` shouts it.
 */
function VenueChoice({ venue, selected, onPress }: { venue: Venue; selected: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      // Both spellings on purpose. Native reads `accessibilityState.checked`; on web,
      // react-native-web did not emit an aria attribute from it, which left the radios
      // with no announced selection at all — the one thing a radio has to convey.
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      accessibilityLabel={`${venue.name}, ${venue.area}`}
      onPress={onPress}
      style={[styles.venue, { borderColor: selected ? theme.primary : theme.border, backgroundColor: theme.backgroundElement }]}>
      <ThemedText themeColor={selected ? 'primary' : 'text'}>{venue.name}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">{venue.area}</ThemedText>
    </Pressable>
  );
}

/**
 * **A choice with room to say what it means.** `Choice` is a pill, which is right for "draft teams"
 * and wrong here: this one decides what kind of match is being called, so it gets a line of
 * explanation and a target you cannot miss.
 */
function OpponentChoice({ title, detail, selected, onPress }: { title: string; detail: string; selected: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.opponentChoice, { borderColor: selected ? theme.primary : theme.border, backgroundColor: theme.backgroundElement }]}>
      <ThemedText themeColor={selected ? 'primary' : 'text'}>{title}</ThemedText>
      <ThemedText type="caption" themeColor="textSecondary">{detail}</ThemedText>
    </Pressable>
  );
}

function Choice({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const theme = useTheme();
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={[styles.choice, { borderColor: selected ? theme.primary : theme.border, backgroundColor: theme.backgroundElement }]}><ThemedText type="caption" themeColor={selected ? 'primary' : 'textSecondary'}>{label}</ThemedText></Pressable>;
}

const styles = StyleSheet.create({ field: { gap: Spacing.one }, fieldSide: { flex: 1, justifyContent: 'flex-end' }, input: { minHeight: 48, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.compact, fontSize: 16 }, notes: { minHeight: 96, paddingVertical: Spacing.compact, textAlignVertical: 'top' }, twoColumns: { flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-end' }, options: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two }, venues: { gap: Spacing.one }, venue: { gap: 2, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.compact, paddingVertical: Spacing.two }, // minHeight rather than padding so the chip stays legal when its label is short.
  matchup: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  matchupSide: { flex: 1, alignItems: 'center', gap: Spacing.one },
  opponentChoices: { gap: Spacing.one },
  opponentChoice: { gap: 2, minHeight: MinTouchTarget, justifyContent: 'center', borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.compact, paddingVertical: Spacing.two },
  opponentRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  opponentCopy: { flex: 1, minWidth: 0, gap: 2 },
  choice: { minHeight: MinTouchTarget, justifyContent: 'center', borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: Spacing.compact },
});
