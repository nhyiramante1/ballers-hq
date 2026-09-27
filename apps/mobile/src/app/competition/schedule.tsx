import { TIMEZONE } from '@campus-ball/shared/config';
import type { CompetitionDetail, Venue } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Field } from '@/components/create/form-field';
import { KickoffPicker } from '@/components/create/kickoff-picker';
import { VenueChoice } from '@/components/create/venue-choice';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { BackButton } from '@/components/ui/back-button';
import { LoadingBall } from '@/components/ui/loading-ball';
import { Screen } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { useTheme } from '@/hooks/use-theme';
import { useAppMode } from '@/providers/app-mode-provider';
import { canManageCompetition, kickoffLabel, nextRoundToSchedule, roundSlots, STAGGER_CHOICES, togglePitch } from '@/view-models/competitions';
import { loadFailureMessage } from '@/view-models/load-failure';
import { defaultKickoffParts, kickoffIsoFromParts } from '@/view-models/match';

/**
 * **Schedule a round — one kickoff, one or more pitches.**
 *
 * An organiser schedules a round, not twelve separate fixtures: the pairings are already decided
 * (the round robin, or the bracket), so the only questions are where and when. Pick several pitches
 * and fixtures kick off at the same time on each (owner, 2026-09-27); the gap is when the next
 * fixture starts on a pitch that has already been used (`roundSlots`).
 */
export default function ScheduleRoundScreen() {
  const api = useMatchApi();
  const { appMode } = useAppMode();
  const theme = useTheme();
  const { id, round } = useLocalSearchParams<{ id: string; round: string }>();
  const [detail, setDetail] = useState<CompetitionDetail | null>(null);
  const [venues, setVenues] = useState<Venue[] | null>(null);
  const [venueIds, setVenueIds] = useState<string[]>([]);
  const [kickoff, setKickoff] = useState(() => defaultKickoffParts(TIMEZONE));
  const [staggerMin, setStaggerMin] = useState<number>(STAGGER_CHOICES[0].minutes);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!api.getCompetition || !id) return;
    let active = true;
    Promise.all([api.getCompetition(id), api.listVenues()]).then(
      ([found, pitches]) => { if (active) { setDetail(found); setVenues(pitches); } },
      (cause: unknown) => { if (active) setLoadError(cause); },
    );
    return () => { active = false; };
  }, [api, id]);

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

  const startIso = kickoffIsoFromParts(kickoff, TIMEZONE);
  const slots = startIso ? roundSlots(startIso, next.pairings.length, venueIds, staggerMin) : [];
  const ready = startIso !== null && venueIds.length > 0 && !pending;
  // The gap only matters when some pitch hosts more than one fixture.
  const needsGap = venueIds.length > 0 ? next.pairings.length > venueIds.length : next.pairings.length > 1;
  const pitchName = (venue: string) => venues?.find((candidate) => candidate.id === venue)?.name ?? 'Pitch';

  async function schedule() {
    if (!ready || !api.scheduleCompetitionRound || !id || !next) return;
    setPending(true);
    setError(null);
    try {
      await api.scheduleCompetitionRound(id, {
        round: next.round,
        fixtures: slots,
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

      <Field label="First kickoff">
        <KickoffPicker value={kickoff} onChange={setKickoff} timeZone={TIMEZONE} />
      </Field>

      {needsGap && (
        <Field label={venueIds.length > 1 ? 'Next kickoff on the same pitch' : 'Between fixtures'}>
          <View style={styles.chips}>
            {STAGGER_CHOICES.map((choice) => {
              const selected = choice.minutes === staggerMin;
              return (
                <Pressable
                  key={choice.minutes}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  aria-checked={selected}
                  onPress={() => setStaggerMin(choice.minutes)}
                  style={[
                    styles.chip,
                    { borderColor: selected ? theme.primary : theme.border, backgroundColor: selected ? theme.backgroundSelected : theme.backgroundElement },
                  ]}>
                  <ThemedText type="smallBold" themeColor={selected ? 'primary' : 'textSecondary'}>{choice.label}</ThemedText>
                </Pressable>
              );
            })}
          </View>
        </Field>
      )}

      <Field label="Pitches">
        <ThemedText type="small" themeColor="textSecondary">
          Pick more than one to play fixtures at the same time.
        </ThemedText>
        <View style={styles.list}>
          {venues.map((venue) => (
            <VenueChoice
              key={venue.id}
              venue={venue}
              selected={venueIds.includes(venue.id)}
              multiple
              onPress={() => setVenueIds((current) => togglePitch(current, venue.id))}
            />
          ))}
        </View>
      </Field>

      <View style={[styles.summary, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
        <ThemedText type="label" themeColor="textSecondary">{next.pairings.length} FIXTURE{next.pairings.length === 1 ? '' : 'S'}</ThemedText>
        {next.pairings.map((pairing, index) => (
          <View key={`${pairing.homeSquadId}-${pairing.awaySquadId}`} style={styles.pairing}>
            <ThemedText type="smallBold" style={styles.time}>{slots[index] ? kickoffLabel(slots[index]!.kickoffAt, 'time') : '—'}</ThemedText>
            <View style={styles.teams}>
              <ThemedText type="small" numberOfLines={1}>{pairing.homeName} v {pairing.awayName}</ThemedText>
              {venueIds.length > 1 && slots[index] && (
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>{pitchName(slots[index]!.venueId)}</ThemedText>
              )}
            </View>
          </View>
        ))}
      </View>

      {error && <ThemedText accessibilityRole="alert" themeColor="warning">{error}</ThemedText>}
      <ActionButton
        label={pending ? 'Scheduling…' : venueIds.length === 0 ? 'Choose a pitch' : `Schedule ${next.name}`}
        disabled={!ready}
        onPress={() => { void schedule(); }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: Spacing.three, minHeight: 40, justifyContent: 'center' },
  list: { gap: Spacing.two },
  summary: { gap: Spacing.two, padding: Spacing.three, borderWidth: 1, borderRadius: Radius.lg },
  pairing: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  time: { width: 76 },
  teams: { flex: 1 },
});
