import type { PlayerSummary } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ProfileFields } from '@/components/account/profile-fields';
import {
  profileFormErrors,
  profileFormFrom,
  profileUpdateFrom,
  togglePosition,
  type ProfileForm,
} from '@/view-models/profile-edit';
import { ThemedText } from '@/components/themed-text';
import { Avatar } from '@/components/ui/avatar';
import { ActionButton } from '@/components/ui/action-button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { useAuthClient } from '@/providers/auth-session-provider';
import { isSignedOut } from '@/view-models/sign-in';

/**
 * Account.
 *
 * **A screen rather than a button on the profile tab**, settled by the owner. Sign-out is
 * the only thing on it today, and a lone button would not have justified the route — but
 * account deletion is fully specified and lands here, and Apple requires it in-app. Bolting
 * sign-out onto the profile tab would mean designing this surface twice, the second time
 * under a review deadline.
 *
 * Reached from Profile. Deliberately not a fourth bottom tab: the tabs are the three things
 * the product is about — what is on, who is playing, how you are doing — and account
 * settings are not a fourth peer of those.
 *
 * **Loads on mount rather than on focus, unlike the tabs.** The tabs stay mounted behind
 * whatever is pushed over them, which is why they need `useFocusEffect` and the refresh
 * tracker; this screen is pushed and unmounts when dismissed, so it is fresh every time it
 * appears. Using the tracker here would be copying a shape rather than a reason.
 */
export default function AccountScreen() {
  const api = useMatchApi();
  const authClient = useAuthClient();
  const [player, setPlayer] = useState<PlayerSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // CB-31. `form` is the edited copy and `player` stays the loaded original, because
  // `profileUpdateFrom` compares the two — a dirty flag would send a field somebody edited
  // and put back.
  const [form, setForm] = useState<ProfileForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const errors = form ? profileFormErrors(form) : [];
  const update = player && form ? profileUpdateFrom(player, form) : null;
  /**
   * One flag for "a request is in flight", covering both writes on this screen.
   *
   * **The blocker Codex New found was that `saving` changed only a button label.** The fields
   * and the Save button were gated on `pending`, which is *sign-out's* state — so during a
   * save nothing was disabled at all. A second tap, or typing while the first request was in
   * flight, and the response's `setForm(profileFormFrom(updated))` overwrites edits made
   * after it was sent. Two responses can also land out of order.
   */
  const busy = pending || saving;

  async function save() {
    // Guarded here as well as by `disabled`, because a disabled prop is a rendering
    // concern and this is the function that writes.
    if (!update || saving) return;
    setSaving(true);
    setError(null);
    try {
      // The server's stored version replaces both, so the screen shows what was written
      // rather than what was typed — and `update` recomputes to null, which is what turns
      // the Save button off and the confirmation on.
      const updated = await api.updateProfile(update);
      setPlayer(updated);
      setForm(profileFormFrom(updated));
      setSaved(true);
    } catch (cause) {
      if (isSignedOut(cause)) { router.replace('/sign-in'); return; }
      // The server's message is more specific than anything this could invent — a refused
      // handle or a name already taken both say something a person can act on.
      setError(cause instanceof ApiClientError ? cause.message : 'Could not save your profile.');
    } finally {
      setSaving(false);
    }
  }

  const load = useCallback(async () => {
    try {
      const loaded = await api.me();
      setPlayer(loaded);
      setForm(profileFormFrom(loaded));
    } catch (cause) {
      // Nothing to show and nothing to sign out of. Sending them to sign-in is the only
      // useful answer, and it is the same rule the tabs apply.
      if (isSignedOut(cause)) router.replace('/sign-in');
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => void load(), [load]);

  async function signOut() {
    setPending(true);
    setError(null);
    try {
      await authClient.signOut();
    } catch {
      // The plugin clears its stored session when the sign-out *response* arrives
      // (`@better-auth/expo` client.js:340), so a failed request leaves you signed in. Say
      // so rather than navigating to a signed-out screen that is not true.
      setError('Could not sign out. Check your connection and try again.');
      setPending(false);
      return;
    }
    // Home, replaced rather than pushed: there is nothing to go back to once the session
    // is gone, and Home is the screen that already knows how to be signed out.
    router.replace('/');
  }

  return (
    <Screen>
      <View style={styles.pinnedRow}>
        <ActionButton label="Back" tone="secondary" onPress={() => router.back()} />
      </View>

      <ThemedText type="caption" themeColor="primary">ACCOUNT</ThemedText>

      {loading && <ThemedText themeColor="textSecondary">Loading…</ThemedText>}

      {player && (
        <View style={styles.identity}>
          <Avatar displayName={player.displayName} avatarUrl={player.avatarUrl} size="md" />
          {/* Named, because "sign out" without saying out of what is a question the screen
              should not make anyone answer from memory — and more so once a person can be
              in more than one squad. */}
          <ThemedText type="section">{player.displayName}</ThemedText>
        </View>
      )}

      {form && player && (
        <>
          <ProfileFields
            form={form}
            errors={errors}
            disabled={busy}
            onChange={(patch) => setForm({ ...form, ...patch })}
            onTogglePosition={(position) =>
              setForm({ ...form, positions: togglePosition(form.positions, position) })}
          />
          {/* Absent rather than disabled-and-explained when nothing has changed: `update`
              is null exactly then, and a Save that is always tappable would report success
              for an operation that did nothing. Present and disabled while invalid, because
              there the reader has made an edit and the per-field message says why. */}
          {update !== null && (
            <ActionButton
              label={saving ? 'Saving…' : 'Save changes'}
              disabled={busy || errors.length > 0}
              onPress={save}
            />
          )}
          {saved && update === null && (
            <ThemedText accessibilityRole="alert" themeColor="textSecondary">Saved.</ThemedText>
          )}
        </>
      )}

      {/* No confirmation, on the owner's instruction and for a reason worth keeping: signing
          out is reversible and dressing it as though it were not would make the dialog that
          *should* stop someone — deleting an account — indistinguishable from routine. */}
      <ActionButton
        label={pending ? 'Signing out…' : 'Sign out'}
        tone="secondary"
        // Also gated on a save in flight: signing out mid-write drops the session under a
        // request whose response would then arrive for a screen that has navigated away.
        disabled={busy}
        onPress={signOut}
      />

      {error && (
        <ThemedText accessibilityRole="alert" themeColor="warning">
          {error}
        </ThemedText>
      )}

      {/* Still empty below the editable fields, and for the original reason: match
          notification preferences need a column `schema.ts` does not have, and account
          deletion needs the endpoint from QUESTIONS.md §5b. Profile editing left this list
          because CB-31 gave it somewhere to save to. */}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pinnedRow: { flexDirection: 'row' },
  identity: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
});
