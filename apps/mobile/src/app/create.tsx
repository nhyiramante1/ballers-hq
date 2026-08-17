import type { RoleKind, TeamMode } from '@campus-ball/shared';
import { LOCALE, TIMEZONE } from '@campus-ball/shared/config';
import type { Venue } from '@campus-ball/shared/contract';
import { createMatchInput } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Screen } from '@/components/ui/screen';
import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { useTheme } from '@/hooks/use-theme';
import { DEFAULT_KICKOFF_TIME, defaultKickoffDate, kickoffIso } from '@/view-models/match';
import { isSignedOut } from '@/view-models/sign-in';

const roleOptions: RoleKind[] = ['ball', 'cones', 'bibs'];

/**
 * "Ends around 5:30 PM", or an empty string when the inputs are not yet a real time.
 *
 * Deliberately silent rather than showing an error: the kickoff fields have their own
 * validation, and a second complaint about the same half-typed input is noise.
 */
function matchEndsLabel(dateText: string, timeText: string, durationText: string): string {
  const kickoffAt = kickoffIso(dateText, timeText);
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
  const api = useMatchApi();
  const theme = useTheme();
  const [venues, setVenues] = useState<Venue[]>([]);
  const [venueId, setVenueId] = useState<string | null>(null);
  const [venuesFailed, setVenuesFailed] = useState(false);
  const [venuesLoading, setVenuesLoading] = useState(true);
  const [kickoffDate, setKickoffDate] = useState(defaultKickoffDate);
  const [kickoffTime, setKickoffTime] = useState(DEFAULT_KICKOFF_TIME);
  const [durationMin, setDurationMin] = useState('90');
  const [minPlayers, setMinPlayers] = useState('10');
  const [maxPlayers, setMaxPlayers] = useState('14');
  const [teamMode, setTeamMode] = useState<TeamMode>('none');
  const [requiredRoles, setRequiredRoles] = useState<RoleKind[]>(['ball']);
  const [notes, setNotes] = useState('');
  const [issues, setIssues] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const venueRequestGeneration = useRef(0);

  const fieldStyle = [styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundElement }];
  // Shown under the duration field. Check-in closes at kickoff + this, and CB-6 marks a
  // confirmed player who never checked in as no_show at the same moment — so a wrong
  // duration does not just mislabel the match, it marks people absent who were still
  // playing. Showing the resulting end time makes that consequence visible up front.
  const endsAtLabel = matchEndsLabel(kickoffDate, kickoffTime, durationMin);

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

  useEffect(() => {
    loadVenues();
    return () => { venueRequestGeneration.current += 1; };
  }, [loadVenues]);

  async function submit() {
    setServerError(null);
    setSignedOut(false);
    if (venueId === null) {
      setIssues({ venueId: 'Pick where you are playing.' });
      return;
    }
    const kickoffAt = kickoffIso(kickoffDate, kickoffTime);
    if (!kickoffAt) {
      setIssues({ kickoffAt: 'Use a real date and a time like 4:00 PM.' });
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
    const parsed = createMatchInput.safeParse({ venueId, kickoffAt, durationMin: duration, minPlayers: minimum, maxPlayers: maximum, teamMode, requiredRoles, notes: notes.trim() === '' ? null : notes.trim() });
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
    <Screen>
      <ActionButton label="Cancel" tone="secondary" onPress={() => router.back()} />
      <ThemedText type="caption" themeColor="primary">CALL A BALL</ThemedText>
      <ThemedText type="title">New match</ThemedText>
      <Field label="Venue" error={issues.venueId}>
        {venuesFailed ? (
          // Was a sentence saying "try again in a moment" with nothing to try it with —
          // and the venue is required, so the whole form was unusable from there.
          <>
            <ThemedText themeColor="warning">Could not load the pitches.</ThemedText>
            <ActionButton label="Try again" tone="secondary" onPress={loadVenues} />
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
        CV-48. `issues.kickoffAt` is one key describing one instant, and it was passed to
        both `Field`s below — so the owner saw the same sentence twice on `1.0.0 (3)`. It
        now renders once, beneath the pair it actually describes.

        `Local time` stays regardless: it explains the timezone the two inputs are read in,
        which is still true while the value is wrong, and hiding it during an error would
        remove the one hint that helps someone fix the thing being complained about.
      */}
      <View style={styles.twoColumns}>
        <Field label="Kickoff date" side><TextInput accessibilityLabel="Kickoff date" autoCapitalize="none" value={kickoffDate} onChangeText={setKickoffDate} style={fieldStyle} placeholder="YYYY-MM-DD" placeholderTextColor={theme.textSecondary} /></Field>
        <Field label="Kickoff time" side><TextInput accessibilityLabel="Kickoff time" autoCapitalize="characters" value={kickoffTime} onChangeText={setKickoffTime} style={fieldStyle} placeholder="4:00 PM" placeholderTextColor={theme.textSecondary} /></Field>
      </View>
      <ThemedText type="caption" themeColor="textSecondary">Local time</ThemedText>
      {/*
        A ternary rather than `&&`: `issues` is `Record<string, string>`, so an empty-string
        value would make `&&` evaluate to `""` and React Native throws on a bare string
        outside a `<Text>`. The guard costs nothing and the failure mode is a redbox.
      */}
      {issues.kickoffAt ? <ThemedText type="caption" themeColor="warning">{issues.kickoffAt}</ThemedText> : null}
      <Field label="Match length (minutes)" error={issues.durationMin}>
        <TextInput accessibilityLabel="Match length in minutes" keyboardType="number-pad" value={durationMin} onChangeText={setDurationMin} style={fieldStyle} />
        <ThemedText type="caption" themeColor="textSecondary">{endsAtLabel}</ThemedText>
      </Field>
      <View style={styles.twoColumns}><Field label="Players to lock" side error={issues.minPlayers}><TextInput accessibilityLabel="Players to lock" keyboardType="number-pad" value={minPlayers} onChangeText={setMinPlayers} style={fieldStyle} /></Field><Field label="Maximum (optional)" side error={issues.maxPlayers}><TextInput accessibilityLabel="Maximum players" keyboardType="number-pad" value={maxPlayers} onChangeText={setMaxPlayers} style={fieldStyle} /></Field></View>
      <Field label="Teams" error={issues.teamMode}><View style={styles.options}>{(['none', 'draft', 'auto'] as TeamMode[]).map((mode) => <Choice key={mode} label={mode} selected={teamMode === mode} onPress={() => setTeamMode(mode)} />)}</View></Field>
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
      <ActionButton label={pending ? 'Calling ball…' : 'Call the ball'} disabled={pending} onPress={submit} />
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

function Choice({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const theme = useTheme();
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={[styles.choice, { borderColor: selected ? theme.primary : theme.border, backgroundColor: theme.backgroundElement }]}><ThemedText type="caption" themeColor={selected ? 'primary' : 'textSecondary'}>{label}</ThemedText></Pressable>;
}

const styles = StyleSheet.create({ field: { gap: Spacing.one }, fieldSide: { flex: 1, justifyContent: 'flex-end' }, input: { minHeight: 48, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.compact, fontSize: 16 }, notes: { minHeight: 96, paddingVertical: Spacing.compact, textAlignVertical: 'top' }, twoColumns: { flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-end' }, options: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two }, venues: { gap: Spacing.one }, venue: { gap: 2, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.compact, paddingVertical: Spacing.two }, // minHeight rather than padding so the chip stays legal when its label is short.
  choice: { minHeight: MinTouchTarget, justifyContent: 'center', borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: Spacing.compact } });
