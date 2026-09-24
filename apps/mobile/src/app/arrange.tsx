import { LOCALE, TIMEZONE } from '@campus-ball/shared/config';
import type { PitchClash, SquadSearchResult, Venue } from '@campus-ball/shared/contract';
import { createSquadMatchInput } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Field } from '@/components/create/form-field';
import { KickoffPicker } from '@/components/create/kickoff-picker';
import { OpponentRows } from '@/components/create/opponent-rows';
import { VenueChoice } from '@/components/create/venue-choice';
import { SquadCrestMark } from '@/components/squad/squad-crest';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { BackButton } from '@/components/ui/back-button';
import { Screen } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { useTheme } from '@/hooks/use-theme';
import { defaultKickoffParts, kickoffIsoFromParts } from '@/view-models/match';
import { offerableSquads } from '@/view-models/arrange-sides';
import { pitchClashNotice } from '@/view-models/pitch-clash-notice';
import { isSignedOut } from '@/view-models/sign-in';

/**
 * **Arranging a fixture you are not playing in — the organiser seat's create screen.**
 *
 * `docs/product/ORGANISER_ROLE_DESIGN.md`, slice 3. It is deliberately *not* a mode on
 * `create.tsx`: that screen's every field assumes the person filling it in is one of the players,
 * from "My squad" down to the team split, and the neutral seat contradicts the assumption rather
 * than varying it. §4 calls the host-who-is-not-a-player the largest correctness risk in the
 * feature; a screen that cannot express "my squad" at all is the honest way to carry it.
 *
 * **Both sides are searches and neither is yours.** The organiser may be a paid coordinator who
 * belongs to no squad in the fixture, so there is no "your squads" shortcut to offer — it would be
 * empty for exactly the person the seat was designed around.
 *
 * **No minimum per side.** Each squad supplies its own threshold when it accepts (§2), which is why
 * `createSquadMatchInput` makes `homeMinPlayers` optional for an organiser: a neutral does not get
 * to decide how many players another squad considers enough.
 */
export default function ArrangeFixtureScreen() {
  const api = useMatchApi();
  const theme = useTheme();
  const [first, setFirst] = useState<SquadSearchResult | null>(null);
  const [second, setSecond] = useState<SquadSearchResult | null>(null);
  const [firstQuery, setFirstQuery] = useState('');
  const [secondQuery, setSecondQuery] = useState('');
  const [firstResults, setFirstResults] = useState<SquadSearchResult[]>([]);
  const [secondResults, setSecondResults] = useState<SquadSearchResult[]>([]);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [venueId, setVenueId] = useState<string | null>(null);
  const [venuesFailed, setVenuesFailed] = useState(false);
  const [venuesLoading, setVenuesLoading] = useState(true);
  const [kickoffAt, setKickoffAt] = useState(() => defaultKickoffParts(TIMEZONE));
  const [durationMin, setDurationMin] = useState('90');
  const [notes, setNotes] = useState('');
  const [clashes, setClashes] = useState<PitchClash[]>([]);
  const [issues, setIssues] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  /**
   * Declared last on purpose: the static screen harness seeds `useState` by declaration order, so a
   * new field appended here cannot shift what the existing suite seeds.
   */
  const [ownSquadIds, setOwnSquadIds] = useState<string[]>([]);
  const venueRequestGeneration = useRef(0);
  const firstSearchGeneration = useRef(0);
  const secondSearchGeneration = useRef(0);
  const clashGeneration = useRef(0);

  const fieldStyle = [styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundElement }];
  /**
   * **The app's zone, not a squad's** — and named rather than hidden. `create.tsx` can use the
   * host squad's zone because the host squad is loaded in full; a squad *search result* carries a
   * name, a handle and a size, and nothing else. Two squads could also disagree about the zone,
   * which no single field can resolve. The picker says "Local time" for the same reason it does
   * there.
   */
  const kickoffIso = kickoffIsoFromParts(kickoffAt, TIMEZONE);
  const duration = Number(durationMin);
  const kickoffTimeLabel = kickoffIso === null ? '' : new Intl.DateTimeFormat(LOCALE, {
    hour: 'numeric', minute: '2-digit', hour12: true, timeZone: TIMEZONE,
  }).format(new Date(kickoffIso));
  const clashNotice = kickoffTimeLabel === '' ? null : pitchClashNotice(clashes, kickoffTimeLabel);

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

  useEffect(() => {
    loadVenues();
    /**
     * **Not for a shortcut — for a refusal the server would otherwise deliver at Send.** The
     * organiser seat is neutral, so the server rejects `asOrganizer` when the creator belongs to
     * either side. Failing to load this is not fatal: the search simply offers everything and the
     * server still refuses, which is where we started.
     */
    api.listMySquads().then(
      (mine) => setOwnSquadIds(mine.map((squad) => squad.id)),
      () => setOwnSquadIds([]),
    );
    return () => {
      venueRequestGeneration.current += 1;
      firstSearchGeneration.current += 1;
      secondSearchGeneration.current += 1;
      clashGeneration.current += 1;
    };
  }, [loadVenues]);

  /**
   * **The nudge, never a gate (§6).** It re-runs on the three fields that can create an overlap and
   * is allowed to fail silently: an overlap the app could not check is not a reason to stop
   * somebody arranging a match, because the app does not own the booking in the first place.
   */
  useEffect(() => {
    if (venueId === null || kickoffIso === null || !Number.isInteger(duration) || duration <= 0) {
      setClashes([]);
      return;
    }
    const generation = ++clashGeneration.current;
    api.checkPitchClashes({ venueId, kickoffAt: kickoffIso, durationMin: duration }).then(
      (found) => { if (generation === clashGeneration.current) setClashes([...found]); },
      () => { if (generation === clashGeneration.current) setClashes([]); },
    );
  }, [api, duration, kickoffIso, venueId]);

  const searchSide = useCallback(async (side: 'first' | 'second', query: string) => {
    const ref = side === 'first' ? firstSearchGeneration : secondSearchGeneration;
    const setResults = side === 'first' ? setFirstResults : setSecondResults;
    (side === 'first' ? setFirstQuery : setSecondQuery)(query);
    const generation = ++ref.current;
    if (query.trim().length < 2) {
      setResults([]);
      return;
    }
    try {
      const found = await api.searchSquads(query.trim());
      if (generation === ref.current) setResults([...found]);
    } catch {
      if (generation === ref.current) setResults([]);
    }
  }, [api]);

  async function submit() {
    setServerError(null);
    setSignedOut(false);
    if (first === null || second === null) {
      setIssues({ [first === null ? 'homeSquadId' : 'awaySquadId']: 'Name both squads before sending the invitations.' });
      return;
    }
    if (venueId === null) {
      setIssues({ venueId: 'Pick where they are playing.' });
      return;
    }
    if (kickoffIso === null) {
      setIssues({ kickoffAt: 'That time does not exist on that day. Pick another.' });
      return;
    }
    if (!Number.isInteger(duration) || duration <= 0) {
      setIssues({ durationMin: 'Match length must be a whole number of minutes.' });
      return;
    }
    const parsed = createSquadMatchInput.safeParse({
      asOrganizer: true,
      homeSquadId: first.id,
      awaySquadId: second.id,
      venueId,
      kickoffAt: kickoffIso,
      durationMin: duration,
      maxPlayers: null,
      teamMode: 'none',
      requiredRoles: [],
      title: null,
      notes: notes.trim() === '' ? null : notes.trim(),
    });
    if (!parsed.success) {
      const nextIssues: Record<string, string> = {};
      for (const issue of parsed.error.issues) nextIssues[String(issue.path[0] ?? 'form')] ??= issue.message;
      setIssues(nextIssues);
      return;
    }
    setIssues({});
    setPending(true);
    try {
      const match = await api.createSquadMatch(parsed.data);
      router.replace(`/match/${match.id}` as never);
    } catch (cause) {
      if (isSignedOut(cause)) setSignedOut(true);
      else setServerError(cause instanceof ApiClientError ? cause.message : 'Could not arrange this fixture.');
    } finally {
      setPending(false);
    }
  }

  return (
    <Screen pinnedHeader={<BackButton />}>
      <ThemedText type="caption" themeColor="primary">ORGANISER</ThemedText>
      <ThemedText type="title">Arrange a fixture</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Between two squads. You will not be playing in it.
      </ThemedText>

      <SquadField
        label="First squad"
        error={issues.homeSquadId}
        chosen={first}
        query={firstQuery}
        results={firstResults}
        excludeId={second?.id ?? null}
        ownSquadIds={ownSquadIds}
        onSearch={(text) => { void searchSide('first', text); }}
        onChoose={(squad) => { setFirst(squad); setFirstResults([]); setFirstQuery(''); }}
        onClear={() => setFirst(null)}
      />
      <SquadField
        label="Second squad"
        error={issues.awaySquadId}
        chosen={second}
        query={secondQuery}
        results={secondResults}
        excludeId={first?.id ?? null}
        ownSquadIds={ownSquadIds}
        onSearch={(text) => { void searchSide('second', text); }}
        onChoose={(squad) => { setSecond(squad); setSecondResults([]); setSecondQuery(''); }}
        onClear={() => setSecond(null)}
      />

      <Field label="Kickoff">
        <KickoffPicker value={kickoffAt} onChange={setKickoffAt} timeZone={TIMEZONE} />
      </Field>
      <ThemedText type="caption" themeColor="textSecondary">Local time</ThemedText>
      {issues.kickoffAt ? <ThemedText type="caption" themeColor="warning">{issues.kickoffAt}</ThemedText> : null}

      <Field label="Match length (minutes)" error={issues.durationMin}>
        <TextInput accessibilityLabel="Match length in minutes" keyboardType="number-pad" value={durationMin} onChangeText={setDurationMin} style={fieldStyle} />
      </Field>

      <Field label="Pitch" error={issues.venueId}>
        {venuesFailed ? (
          <ThemedText themeColor="warning">Could not load the pitches.</ThemedText>
        ) : venuesLoading ? (
          <ThemedText themeColor="textSecondary">Loading pitches…</ThemedText>
        ) : venues.length === 0 ? (
          <ThemedText themeColor="warning">No pitches are set up yet, so there is nowhere to arrange a fixture.</ThemedText>
        ) : (
          <View accessibilityRole="radiogroup" style={styles.venues}>
            {venues.map((venue) => (
              <VenueChoice key={venue.id} venue={venue} selected={venue.id === venueId} onPress={() => setVenueId(venue.id)} />
            ))}
          </View>
        )}
      </Field>

      {/* Inline, beneath the pitch and the time it is about. Never a dialog, and it never blocks Send. */}
      {clashNotice !== null && (
        clashNotice.tone === 'nudge' ? (
          <View style={[styles.nudge, { borderColor: theme.warning, backgroundColor: `${theme.warning}1A` }]}>
            <ThemedText type="smallBold" style={{ color: theme.warning }}>{clashNotice.headline}</ThemedText>
            {clashNotice.detail !== null && (
              <ThemedText type="caption" themeColor="textSecondary">{clashNotice.detail}</ThemedText>
            )}
          </View>
        ) : (
          /* `small`, not `caption`: caption uppercases, and a shouted sentence is not "a plain line". */
          <ThemedText type="small" themeColor="textSecondary">{clashNotice.headline}</ThemedText>
        )
      )}

      <Field label="Notes (optional)" error={issues.notes}>
        <TextInput accessibilityLabel="Fixture notes" multiline value={notes} onChangeText={setNotes} style={[fieldStyle, styles.notes]} />
      </Field>

      {signedOut && (
        <>
          <ThemedText themeColor="textSecondary">
            Your session ended while you were filling this in. Sign in and the invitations are one tap away.
          </ThemedText>
          <ActionButton label="Sign in" onPress={() => router.push('/sign-in')} />
        </>
      )}
      {serverError && <ThemedText themeColor="warning">{serverError}</ThemedText>}

      {/*
        Said once, at the point of sending, because it is the thing that most surprises somebody
        arranging their first fixture: nothing happens until both squads answer (§2).
      */}
      <ThemedText type="small" themeColor="textSecondary">
        Both squads have to accept before anyone can say they are in.
      </ThemedText>
      <ActionButton
        label={pending ? 'Sending…' : 'Send both invitations'}
        disabled={pending || venuesFailed}
        onPress={() => { void submit(); }}
      />
    </Screen>
  );
}

/**
 * One side of the fixture: a search until it is chosen, a row with a way back afterwards.
 *
 * **`excludeId` keeps the other side out of the results** rather than refusing the choice at
 * submit. CV-185 is the precedent — a squad was allowed to be picked as its own opponent, the
 * header read "Eastside United vs Eastside United", and the only thing that objected was the
 * server. Here the same mistake is simply not offered.
 */
function SquadField({
  label,
  error,
  chosen,
  query,
  results,
  excludeId,
  ownSquadIds,
  onSearch,
  onChoose,
  onClear,
}: {
  label: string;
  error?: string;
  chosen: SquadSearchResult | null;
  query: string;
  results: readonly SquadSearchResult[];
  excludeId: string | null;
  ownSquadIds: readonly string[];
  onSearch: (query: string) => void;
  onChoose: (squad: SquadSearchResult) => void;
  onClear: () => void;
}) {
  const theme = useTheme();
  const { rows: offered, withheldOwn } = offerableSquads(results, { excludeId, ownSquadIds });
  return (
    <Field label={label} error={error}>
      {chosen === null ? (
        <>
          <TextInput
            accessibilityLabel={label}
            style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundElement }]}
            placeholder="Search public squads"
            placeholderTextColor={theme.textSecondary}
            autoCorrect={false}
            value={query}
            onChangeText={onSearch}
          />
          {/*
            **Never both.** "No public squad by that name" is false when the squad exists and was
            withheld, and showing the two together tells somebody their search failed *and* that it
            found their own squad. The withholding is the more specific answer, so it wins.
          */}
          {withheldOwn ? (
            <ThemedText type="small" themeColor="textSecondary">
              Your own squads are not listed. An organiser cannot arrange a fixture for a squad they belong to.
            </ThemedText>
          ) : query.trim().length >= 2 && offered.length === 0 ? (
            <ThemedText type="small" themeColor="textSecondary">
              No public squad by that name. Private squads do not appear here.
            </ThemedText>
          ) : null}
          <OpponentRows rows={offered} onSelect={onChoose} />
        </>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${chosen.name}, change`}
          onPress={onClear}
          style={[styles.chosen, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
          <SquadCrestMark name={chosen.name} crest={chosen.crest} size={36} />
          <View style={styles.chosenCopy}>
            <ThemedText>{chosen.name}</ThemedText>
            <ThemedText type="caption" themeColor="textSecondary">{chosen.memberCount} members</ThemedText>
          </View>
          <ThemedText type="caption" themeColor="primary">Change</ThemedText>
        </Pressable>
      )}
    </Field>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 48, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.compact, fontSize: 16 },
  notes: { minHeight: 96, paddingVertical: Spacing.compact, textAlignVertical: 'top' },
  venues: { gap: Spacing.one },
  chosen: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.compact,
    paddingVertical: Spacing.two,
  },
  chosenCopy: { flex: 1, minWidth: 0, gap: 2 },
  nudge: { gap: 2, borderWidth: 1.5, borderRadius: Radius.md, paddingHorizontal: Spacing.compact, paddingVertical: Spacing.two },
});
