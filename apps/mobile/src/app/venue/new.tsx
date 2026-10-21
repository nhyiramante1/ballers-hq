import { createSquadVenueInput, type Venue } from '@campus-ball/shared/contract';
import { SITE_URL } from '@campus-ball/shared/config';
import * as Location from 'expo-location';
import * as WebBrowser from 'expo-web-browser';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Field } from '@/components/create/form-field';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { BackButton } from '@/components/ui/back-button';
import { Screen } from '@/components/ui/screen';
import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { useTheme } from '@/hooks/use-theme';
import { rememberCreatedVenue } from '@/lib/created-venue';
import { checkInInputFromLocation } from '@/view-models/check-in-location';
import { coordinatesFromPinReturn, PIN_RETURN_URL, pinPageUrl, venuesFromNearbyFailure, venuesNear } from '@/view-models/venues';

/** A pitch is set from where someone stands, so the reading must be tighter than a check-in's. */
const PITCH_ACCURACY_M = 50;

type Spot = { lat: number; lng: number; source: 'here' | 'pin'; accuracyM?: number };

/**
 * **Add a pitch: owner, 2026-09-28.** Any active squad member adds a pitch for their squad. The spot comes
 * from standing on it ("I'm at the pitch now", one location reading, the same permission check-in uses);
 * the map-pin page follows once its key exists. Before saving, an existing venue within 150 m is offered
 * instead ("Is this Phi Chi Field?"), so the list does not fill with copies of the same field.
 */
export default function AddPitchScreen() {
  const { squadId } = useLocalSearchParams<{ squadId?: string }>();
  const api = useMatchApi();
  const theme = useTheme();
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [pitchCount, setPitchCount] = useState('');
  const [spot, setSpot] = useState<Spot | null>(null);
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nearby, setNearby] = useState<Venue[]>([]);
  const fieldStyle = [styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundElement }];

  const readCurrentLocation = async () => {
    setLocating(true);
    setError(null);
    try {
      if (!await Location.hasServicesEnabledAsync()) {
        setError('Turn on Location Services to set the pitch from where you are.');
        return;
      }
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== Location.PermissionStatus.GRANTED) {
        setError('Location permission is needed to set the pitch from where you are standing.');
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const measured = checkInInputFromLocation(position.coords, PITCH_ACCURACY_M);
      if (!measured.ok) {
        setError(measured.reason === 'not_precise_enough'
          ? 'Your location is not precise enough yet. Stand on the pitch in the open and try again.'
          : 'Your location could not be read. Try again.');
        return;
      }
      setSpot({ lat: measured.input.lat, lng: measured.input.lng, source: 'here', accuracyM: measured.input.accuracyM ?? undefined });
      setNearby([]);
    } catch {
      setError('Your location could not be read. Try again.');
    } finally {
      setLocating(false);
    }
  };

  /**
   * **Drop a pin — for a pitch you are not standing on** (organisers, planners). The site's map page opens
   * in the in-app browser sheet and hands the spot back; no native map, so it ships as a live update.
   */
  const dropPin = async () => {
    setError(null);
    try {
      const origin = process.env.EXPO_PUBLIC_API_URL ?? SITE_URL;
      const start = spot ? { lat: spot.lat, lng: spot.lng } : null;
      const result = await WebBrowser.openAuthSessionAsync(pinPageUrl(origin, start), PIN_RETURN_URL);
      if (result.type !== 'success') return;
      const picked = coordinatesFromPinReturn(result.url);
      if (!picked) {
        setError('That pin could not be read. Try placing it again.');
        return;
      }
      setSpot({ lat: picked.lat, lng: picked.lng, source: 'pin' });
      setNearby([]);
    } catch {
      setError('The map could not be opened. Try again.');
    }
  };

  const save = async (confirmNearby: boolean) => {
    if (!squadId) return;
    setError(null);
    if (!spot) {
      setError('Set where the pitch is first.');
      return;
    }
    const count = pitchCount.trim() === '' ? null : Number(pitchCount);
    const parsed = createSquadVenueInput.safeParse({
      name,
      notes: notes.trim() === '' ? null : notes.trim(),
      pitchCount: count,
      lat: spot.lat,
      lng: spot.lng,
      source: spot.source,
      ...(confirmNearby ? { confirmNearby: true } : {}),
    });
    if (!parsed.success) {
      setError(name.trim().length < 2
        ? 'Give the pitch a name of at least 2 characters.'
        : 'Pitches must be a whole number from 1 to 12.');
      return;
    }
    setSaving(true);
    try {
      if (!confirmNearby) {
        const close = venuesNear(await api.listVenues(), spot.lat, spot.lng);
        if (close.length > 0) {
          setNearby(close);
          return;
        }
      }
      const venue = await api.createSquadVenue(squadId, parsed.data);
      rememberCreatedVenue(venue);
      router.back();
    } catch (cause) {
      const serverNearby = venuesFromNearbyFailure(cause);
      if (serverNearby.length > 0) {
        setNearby(serverNearby);
        return;
      }
      setError(cause instanceof Error && cause.message ? cause.message : 'The pitch could not be added. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const pickExisting = (venue: Venue) => {
    rememberCreatedVenue(venue);
    router.back();
  };

  return (
    <Screen pinnedHeader={<BackButton />}>
      <ThemedText type="caption" themeColor="primary">YOUR SQUAD’S PITCHES</ThemedText>
      <ThemedText type="section" accessibilityRole="header">Add a pitch</ThemedText>
      <ThemedText themeColor="textSecondary">
        Everyone in your squad can pick it when they call a match, and check in there.
      </ThemedText>

      <Field label="Name">
        <TextInput
          accessibilityLabel="Pitch name"
          value={name}
          onChangeText={setName}
          maxLength={60}
          placeholder="e.g. Knollcrest Field 2"
          placeholderTextColor={theme.textSecondary}
          style={fieldStyle}
        />
      </Field>

      <Field label="Where is it?">
        {spot ? (
          <View style={[styles.spot, { borderColor: theme.primary, backgroundColor: theme.backgroundSelected }]}>
            <ThemedText type="smallBold" themeColor="primary">
              {spot.source === 'pin' ? '✓ Pinned on the map' : '✓ Set from where you’re standing'}
            </ThemedText>
            {spot.accuracyM !== undefined && (
              <ThemedText type="small" themeColor="textSecondary">Accurate to about {Math.round(spot.accuracyM)} m</ThemedText>
            )}
          </View>
        ) : (
          <ThemedText type="small" themeColor="textSecondary">
            Standing on it? Use your location, read once and only to place the pitch. Not there? Drop a pin on the map.
          </ThemedText>
        )}
        <ActionButton
          label={locating ? 'Finding you…' : spot ? 'Set it again' : 'I’m at the pitch now'}
          tone={spot ? 'secondary' : 'primary'}
          disabled={locating || saving}
          onPress={() => { void readCurrentLocation(); }}
        />
        <ActionButton
          label={spot?.source === 'pin' ? 'Move the pin' : 'Drop a pin on the map'}
          tone="secondary"
          disabled={locating || saving}
          onPress={() => { void dropPin(); }}
        />
      </Field>

      <Field label="Directions (optional)">
        <TextInput
          accessibilityLabel="Directions to the pitch"
          value={notes}
          onChangeText={setNotes}
          maxLength={200}
          multiline
          placeholder="e.g. Behind the gym, use the south gate"
          placeholderTextColor={theme.textSecondary}
          style={[fieldStyle, styles.multiline]}
        />
      </Field>

      <Field label="Pitches here (optional)">
        <TextInput
          accessibilityLabel="Number of pitches at this venue"
          value={pitchCount}
          onChangeText={setPitchCount}
          keyboardType="number-pad"
          maxLength={2}
          placeholder="1"
          placeholderTextColor={theme.textSecondary}
          style={fieldStyle}
        />
      </Field>

      {nearby.length > 0 && (
        <View style={[styles.nearby, { borderColor: theme.warning, backgroundColor: theme.backgroundElement }]}>
          <ThemedText type="smallBold">Is this {nearby[0]?.name}?</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {nearby.length === 1 ? 'A venue already exists' : `${nearby.length} venues already exist`} within 150 m of this spot.
          </ThemedText>
          {nearby.map((venue) => (
            <ActionButton key={venue.id} label={`Use ${venue.name}`} onPress={() => pickExisting(venue)} />
          ))}
          <ActionButton label="No, add a new pitch" tone="secondary" disabled={saving} onPress={() => { void save(true); }} />
        </View>
      )}

      {error && <ThemedText accessibilityRole="alert" themeColor="warning">{error}</ThemedText>}

      {nearby.length === 0 && (
        <ActionButton label={saving ? 'Adding…' : 'Add pitch'} disabled={saving || locating} onPress={() => { void save(false); }} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: MinTouchTarget, borderRadius: Radius.md, borderWidth: 1, paddingHorizontal: Spacing.two },
  multiline: { minHeight: 72, paddingTop: Spacing.two, textAlignVertical: 'top' },
  spot: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.two, gap: Spacing.half },
  nearby: { borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.three, gap: Spacing.two },
});
