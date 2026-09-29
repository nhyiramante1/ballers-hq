import { TIMEZONE } from '@campus-ball/shared/config';
import type { CompetitionDetail, Venue } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { zonedParts } from '@campus-ball/shared/time';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Field } from '@/components/create/form-field';
import { KickoffPicker } from '@/components/create/kickoff-picker';
import { VenueList } from '@/components/create/venue-list';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { BackButton } from '@/components/ui/back-button';
import { LoadingBall } from '@/components/ui/loading-ball';
import { Screen } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { useTheme } from '@/hooks/use-theme';
import { useAppMode } from '@/providers/app-mode-provider';
import {
  canManageCompetition,
  nextRoundToSchedule,
  roundDraftsReady,
  roundSlots,
  STAGGER_CHOICES,
  togglePitch,
  type Pairing,
} from '@/view-models/competitions';
import { loadFailureMessage } from '@/view-models/load-failure';
import { defaultKickoffParts, kickoffIsoFromParts, type KickoffParts } from '@/view-models/match';
import { groupVenues, mergeVenues, venueChipLabel, venueSubtitle } from '@/view-models/venues';

type Draft = { kickoff: KickoffParts; venueId: string | null };

function partsOf(iso: string): KickoffParts {
  const { year, month, day, hour, minute } = zonedParts(new Date(iso), TIMEZONE);
  return { year, month, day, hour, minute };
}

/**
 * **Schedule a round — the organiser sets each fixture's venue and kickoff (owner, 2026-09-27).**
 *
 * The pairings are already decided (the round robin, or the bracket); where and when each one is
 * played is the organiser's call, fixture by fixture — other days, the same time, several on one
 * venue at once (Phi Chi regularly hosts two or three matches together). Every row starts on the
 * same default kickoff with **no venue chosen**, so nothing is picked for them. "Fill in all at once"
 * is an optional shortcut (`roundSlots`) that writes into the rows; every row stays editable.
 */
export default function ScheduleRoundScreen() {
  const api = useMatchApi();
  const { appMode } = useAppMode();
  const theme = useTheme();
  const { id, round } = useLocalSearchParams<{ id: string; round: string }>();
  const [detail, setDetail] = useState<CompetitionDetail | null>(null);
  const [venues, setVenues] = useState<Venue[] | null>(null);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [fillOpen, setFillOpen] = useState(false);
  const [fillVenueIds, setFillVenueIds] = useState<string[]>([]);
  const [fillKickoff, setFillKickoff] = useState(() => defaultKickoffParts(TIMEZONE));
  const [fillGapMin, setFillGapMin] = useState<number>(STAGGER_CHOICES[0].minutes);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!api.getCompetition || !id) return;
    let active = true;
    Promise.all([api.getCompetition(id), api.listVenues()]).then(
      // The organiser may also schedule at the entered squads' pitches, which their own list cannot show.
      ([found, pitches]) => { if (active) { setDetail(found); setVenues(mergeVenues(pitches, found.venues ?? [])); } },
      (cause: unknown) => { if (active) setLoadError(cause); },
    );
    return () => { active = false; };
  }, [api, id]);

  const fixtureCount = detail ? nextRoundToSchedule(detail)?.pairings.length ?? 0 : 0;
  useEffect(() => {
    setDrafts(Array.from(
      { length: fixtureCount },
      () => ({ kickoff: defaultKickoffParts(TIMEZONE), venueId: null }),
    ));
  }, [fixtureCount, id, round]);

  if (!detail || !venues) {
    return (
      <Screen pinnedHeader={<BackButton />}>
        {loadError === null
          ? <LoadingBall label="Loading the round…" />
          : <ThemedText themeColor="warning">{loadFailureMessage(loadError, 'Could not load this round.')}</ThemedText>}
      </Screen>
    );
  }

  const next = nextRoundToSchedule(detail);
  if (!canManageCompetition(detail, appMode)) {
    return (
      <Screen pinnedHeader={<BackButton />}>
        <ThemedText type="section">Organizer access required</ThemedText>
        <ThemedText themeColor="textSecondary">Only the organizer of this competition can schedule its rounds.</ThemedText>
      </Screen>
    );
  }

  if (!next || String(next.round) !== round) {
    return (
      <Screen pinnedHeader={<BackButton />}>
        <ThemedText type="section">Nothing to schedule</ThemedText>
        <ThemedText themeColor="textSecondary">This round is already scheduled, or it is waiting on results.</ThemedText>
      </Screen>
    );
  }

  const fixtures = drafts.map((draft) => ({ kickoffAt: kickoffIsoFromParts(draft.kickoff, TIMEZONE), venueId: draft.venueId }));
  const ready = drafts.length === next.pairings.length && roundDraftsReady(fixtures) && !pending;
  const unchosen = fixtures.filter((fixture) => fixture.venueId === null).length;

  function update(index: number, patch: Partial<Draft>) {
    setDrafts((current) => current.map((draft, at) => (at === index ? { ...draft, ...patch } : draft)));
  }

  function fillIn() {
    const startIso = kickoffIsoFromParts(fillKickoff, TIMEZONE);
    if (!startIso || fillVenueIds.length === 0 || !next) return;
    const slots = roundSlots(startIso, next.pairings.length, fillVenueIds, fillGapMin);
    setDrafts(slots.map((slot) => ({ kickoff: partsOf(slot.kickoffAt), venueId: slot.venueId })));
    setFillOpen(false);
  }

  async function schedule() {
    if (!ready || !api.scheduleCompetitionRound || !id || !next) return;
    setPending(true);
    setError(null);
    try {
      await api.scheduleCompetitionRound(id, {
        round: next.round,
        fixtures: fixtures.map((fixture) => ({ kickoffAt: fixture.kickoffAt!, venueId: fixture.venueId! })),
      });
      router.back();
    } catch (cause) {
      setError(cause instanceof ApiClientError ? cause.message : 'That didn’t save. Check your connection and try again.');
      setPending(false);
    }
  }

  return (
    <Screen pinnedHeader={<BackButton />}>
      <ThemedText type="caption" themeColor="primary">{detail.competition.name.toUpperCase()}</ThemedText>
      <ThemedText type="section" accessibilityRole="header">Schedule {next.name}</ThemedText>
      <ThemedText themeColor="textSecondary">
        Choose where and when each fixture is played — any day, and as many at once on a venue as it can hold.
      </ThemedText>

      {next.pairings.length > 1 && (
        <View style={[styles.fill, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: fillOpen }}
            onPress={() => setFillOpen((open) => !open)}
            style={styles.fillHeader}>
            <ThemedText type="smallBold">Fill in all at once</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">{fillOpen ? 'Close' : 'Optional'}</ThemedText>
          </Pressable>
          {fillOpen && (
            <View style={styles.fillBody}>
              <Field label="First kickoff">
                <KickoffPicker value={fillKickoff} onChange={setFillKickoff} timeZone={TIMEZONE} />
              </Field>
              <Field label="Venues">
                <VenueList
                  venues={venues}
                  multiple
                  isSelected={(venue) => fillVenueIds.includes(venue.id)}
                  onToggle={(venue) => setFillVenueIds((current) => togglePitch(current, venue.id))}
                />
              </Field>
              <Field label="Between kickoffs">
                <View style={styles.chips}>
                  {STAGGER_CHOICES.map((choice) => (
                    <Chip
                      key={choice.minutes}
                      label={choice.label}
                      selected={choice.minutes === fillGapMin}
                      onPress={() => setFillGapMin(choice.minutes)}
                    />
                  ))}
                </View>
              </Field>
              <ActionButton
                label={fillVenueIds.length === 0 ? 'Choose a venue to fill in' : `Fill in ${next.pairings.length} fixtures`}
                tone="secondary"
                disabled={fillVenueIds.length === 0}
                onPress={fillIn}
              />
            </View>
          )}
        </View>
      )}

      {next.pairings.map((pairing, index) => (
        <FixtureEditor
          key={`${pairing.homeSquadId}-${pairing.awaySquadId}`}
          pairing={pairing}
          draft={drafts[index]}
          venues={venues}
          onChange={(patch) => update(index, patch)}
        />
      ))}

      {error && <ThemedText accessibilityRole="alert" themeColor="warning">{error}</ThemedText>}
      <ActionButton
        label={pending
          ? 'Scheduling…'
          : unchosen > 0
            ? `Choose a venue for ${unchosen} fixture${unchosen === 1 ? '' : 's'}`
            : `Schedule ${next.name}`}
        disabled={!ready}
        onPress={() => { void schedule(); }}
      />
    </Screen>
  );
}

function FixtureEditor({
  pairing,
  draft,
  venues,
  onChange,
}: {
  pairing: Pairing;
  draft: Draft | undefined;
  venues: Venue[];
  onChange: (patch: Partial<Draft>) => void;
}) {
  const theme = useTheme();
  if (!draft) return null;
  return (
    <View style={[styles.fixture, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
      <ThemedText type="smallBold">{pairing.homeName} v {pairing.awayName}</ThemedText>
      <KickoffPicker value={draft.kickoff} onChange={(kickoff) => onChange({ kickoff })} timeZone={TIMEZONE} />
      <View accessibilityRole="radiogroup" accessibilityLabel={`Venue for ${pairing.homeName} v ${pairing.awayName}`} style={styles.chips}>
        {/* Recommended first, then squad pitches labelled with their squad — the origin shows here too. */}
        {[...groupVenues(venues).recommended, ...groupVenues(venues).squad].map((venue) => (
          <Chip
            key={venue.id}
            label={venueChipLabel(venue)}
            accessibilityLabel={`${venue.name}, ${venueSubtitle(venue)}`}
            selected={draft.venueId === venue.id}
            onPress={() => onChange({ venueId: venue.id })}
          />
        ))}
      </View>
    </View>
  );
}

function Chip({ label, accessibilityLabel, selected, onPress }: {
  label: string;
  accessibilityLabel?: string;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      onPress={onPress}
      style={[
        styles.chip,
        { borderColor: selected ? theme.primary : theme.border, backgroundColor: selected ? theme.backgroundSelected : theme.background },
      ]}>
      <ThemedText type="smallBold" themeColor={selected ? 'primary' : 'textSecondary'}>{label}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: Spacing.three, minHeight: 40, justifyContent: 'center' },
  list: { gap: Spacing.two },
  fill: { borderWidth: 1, borderRadius: Radius.lg, overflow: 'hidden' },
  fillHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: Spacing.three, minHeight: 48 },
  fillBody: { gap: Spacing.three, paddingHorizontal: Spacing.three, paddingBottom: Spacing.three },
  fixture: { gap: Spacing.two, padding: Spacing.three, borderWidth: 1, borderRadius: Radius.lg },
});
