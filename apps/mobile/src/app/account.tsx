import type { MyProfile, UserBlock } from '@campus-ball/shared/contract';
import {
  COMMUNITY_STANDARDS_URL,
  COPYRIGHT_URL,
  PRIVACY_URL,
  SUPPORT_URL,
} from '@campus-ball/shared/config';
import { ApiClientError } from '@campus-ball/shared/mock';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, StyleSheet, Switch, View } from 'react-native';

import { ProfileFields } from '@/components/account/profile-fields';
import { BlockedPlayersSection } from '@/components/account/blocked-players-section';
import { AccountActionButton } from '@/components/account/account-action-button';
import {
  accountControls,
  profileFormErrors,
  profileFormFrom,
  profileUpdateFrom,
  togglePosition,
  type ProfileForm,
} from '@/view-models/profile-edit';
import { ThemedText } from '@/components/themed-text';
import { Avatar } from '@/components/ui/avatar';
import { ActionButton } from '@/components/ui/action-button';
import { BackButton } from '@/components/ui/back-button';
import { LoadingBall } from '@/components/ui/loading-ball';
import { Screen } from '@/components/ui/screen';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { useTheme } from '@/hooks/use-theme';
import { useAuthClient } from '@/providers/auth-session-provider';
import { useThemePreference } from '@/providers/theme-preference-provider';
import type { AppMode } from '@campus-ball/shared/contract';
import { isSignedOut } from '@/view-models/sign-in';
import { modeName, modeSwitchCopy, modeSwitchRefusal, showsModeSwitch } from '@/view-models/app-mode-switch';
import { postSessionNavigation } from '@/view-models/experience-entry';
import { ClientUpdateGateScreen } from '@/components/client-update-gate';
import { useExperienceMode } from '@/providers/experience-mode-provider';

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
  const { mode, returnToChoices } = useExperienceMode();
  const theme = useTheme();
  // Read, not owned. §11's theme seam: this screen consumes the mechanism and must not
  // edit it. `persists` is the same question `ThemeToggle` asks itself — see the section
  // below for why the heading has to ask it too.
  const { persists: themePersists } = useThemePreference();
  const [player, setPlayer] = useState<MyProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // CB-31. `form` is the edited copy and `player` stays the loaded original, because
  // `profileUpdateFrom` compares the two — a dirty flag would send a field somebody edited
  // and put back.
  const [form, setForm] = useState<ProfileForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [notificationSaving, setNotificationSaving] = useState(false);
  const [crossSquadRatingSaving, setCrossSquadRatingSaving] = useState(false);
  const [lineupViewSaving, setLineupViewSaving] = useState(false);
  const [visibilitySaving, setVisibilitySaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [blocks, setBlocks] = useState<UserBlock[]>([]);
  const [blocksLoading, setBlocksLoading] = useState(true);
  const [unblockingUserId, setUnblockingUserId] = useState<string | null>(null);
  const [blocksError, setBlocksError] = useState<string | null>(null);
  /** Demo-only preview of CV-181's update dialogs; see the section that sets it. */
  const [updatePreview, setUpdatePreview] = useState<
    { gate: 'blocked' | 'nudge'; updateUrl: string | null; updateError?: string } | null
  >(null);
  /**
   * **Declared last, and that is not cosmetic.** The static screen harness seeds `useState` by
   * declaration order, so a field inserted among the existing ones silently shifts every seeded
   * value after it — which is exactly what adding this in the middle did to the blocked-players
   * suite.
   */
  const [modeSaving, setModeSaving] = useState(false);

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
  const controls = accountControls({
    signingOut: pending,
    // Only the profile Save locks the fields. A settings toggle is its own write and used to dim
    // the whole screen for its round trip — owner, 2026-09-21: "page kind of micro refreshes".
    saving,
    hasChanges: update !== null,
    errorCount: errors.length,
  });

  const leaveToChoices = useCallback(() => {
    const next = postSessionNavigation(router.canDismiss());
    if (next.dismissAll) router.dismissAll();
    router.replace(next.href);
    returnToChoices();
  }, [returnToChoices]);

  async function save() {
    // Guarded here as well as by `disabled`, because a disabled prop is a rendering
    // concern and this is the function that writes.
    if (!update || saving || notificationSaving || crossSquadRatingSaving || lineupViewSaving || visibilitySaving) return;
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
      if (isSignedOut(cause)) { leaveToChoices(); return; }
      // The server's message is more specific than anything this could invent — a refused
      // handle or a name already taken both say something a person can act on.
      setError(cause instanceof ApiClientError ? cause.message : 'Could not save your profile.');
    } finally {
      setSaving(false);
    }
  }

  const load = useCallback(async () => {
    try {
      const [profileResult, blocksResult] = await Promise.allSettled([
        api.me(),
        api.listUserBlocks(),
      ]);
      if (profileResult.status === 'rejected') throw profileResult.reason;
      setPlayer(profileResult.value);
      setForm(profileFormFrom(profileResult.value));
      if (blocksResult.status === 'fulfilled') {
        setBlocks(blocksResult.value);
      } else {
        setBlocksError('Could not load blocked players. Reopen Account to try again.');
      }
    } catch (cause) {
      // Nothing to show and nothing to sign out of. Return to the neutral real/demo choice;
      // assuming they want another sign-in is the legacy path this boundary removes.
      if (isSignedOut(cause)) leaveToChoices();
    } finally {
      setLoading(false);
      setBlocksLoading(false);
    }
  }, [api, leaveToChoices]);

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
    leaveToChoices();
  }

  async function setMatchNotifications(enabled: boolean) {
    if (!player || notificationSaving || crossSquadRatingSaving || lineupViewSaving || visibilitySaving || saving || player.matchNotificationsEnabled === enabled) return;
    setNotificationSaving(true);
    setError(null);
    // Optimistic, and reverted with a message if the server refuses. The earlier version waited
    // in the old state, which on a device reads as the switch flipping back and then forward.
    const previous = player;
    setPlayer({ ...player, matchNotificationsEnabled: enabled });
    try {
      setPlayer(await api.updateProfile({ matchNotificationsEnabled: enabled }));
    } catch (cause) {
      if (isSignedOut(cause)) { leaveToChoices(); return; }
      setPlayer(previous);
      setError(cause instanceof ApiClientError ? cause.message : 'Could not update notifications.');
    } finally {
      setNotificationSaving(false);
    }
  }

  /**
   * **Switching costs the person something, so it is not optimistic.**
   *
   * Every other control here flips first and reverts on refusal, because the worst case is a switch
   * that bounces. This one changes which notifications reach a phone; showing it as done and then
   * undoing it would be a lie about something the person is relying on. It waits for the server,
   * which is the only thing that actually knows the mode.
   */
  async function switchMode(target: AppMode) {
    if (!player || modeSaving || saving || pending) return;
    setModeSaving(true);
    setError(null);
    try {
      setPlayer(await api.updateProfile({ appMode: target }));
    } catch (cause) {
      if (isSignedOut(cause)) { leaveToChoices(); return; }
      /**
       * `forbidden` here is not "you may not" — it is the last fixture ending between the profile
       * load and the tap. The server's own words would read as a permission refusal.
       */
      setError(cause instanceof ApiClientError && cause.code === 'forbidden'
        ? modeSwitchRefusal()
        : 'Could not switch mode.');
    } finally {
      setModeSaving(false);
    }
  }

  async function setCrossSquadRatings(enabled: boolean) {
    if (
      !player || crossSquadRatingSaving || notificationSaving || lineupViewSaving || visibilitySaving || saving ||
      player.allowCrossSquadRatings === enabled
    ) return;
    setCrossSquadRatingSaving(true);
    setError(null);
    const previous = player;
    setPlayer({ ...player, allowCrossSquadRatings: enabled });
    try {
      setPlayer(await api.updateProfile({ allowCrossSquadRatings: enabled }));
    } catch (cause) {
      if (isSignedOut(cause)) { leaveToChoices(); return; }
      setPlayer(previous);
      setError(cause instanceof ApiClientError
        ? cause.message
        : 'Could not update cross-squad rating consent.');
    } finally {
      setCrossSquadRatingSaving(false);
    }
  }

  async function setDefaultLineupView(mode: 'both' | 'ours') {
    if (
      !player || !player.supportsSquadMatchSettings || lineupViewSaving ||
      crossSquadRatingSaving || notificationSaving || visibilitySaving || saving ||
      (player.lineupViewMode ?? 'both') === mode
    ) return;
    setLineupViewSaving(true);
    setError(null);
    const previous = player;
    setPlayer({ ...player, lineupViewMode: mode });
    try {
      // The account and every per-match override share one optimistic clock. Use the revision
      // returned in the reloaded profile so a stale Account screen cannot overwrite a newer match
      // choice made on another device.
      setPlayer(await api.updateAccountLineupView({
        mode,
        expectedPreferenceRevision: player.lineupViewRevision ?? 0,
      }));
    } catch (cause) {
      if (isSignedOut(cause)) { leaveToChoices(); return; }
      setPlayer(previous);
      setError(cause instanceof ApiClientError
        ? cause.message
        : 'Could not update your lineup view default.');
    } finally {
      setLineupViewSaving(false);
    }
  }

  async function setProfileVisibility(isPublic: boolean) {
    const visibility = isPublic ? 'public' : 'private';
    if (!player || visibilitySaving || notificationSaving || crossSquadRatingSaving || lineupViewSaving || saving || player.visibility === visibility) return;
    setVisibilitySaving(true);
    setError(null);
    const previous = player;
    setPlayer({ ...player, visibility });
    try {
      setPlayer(await api.updateProfile({ visibility }));
    } catch (cause) {
      if (isSignedOut(cause)) { leaveToChoices(); return; }
      setPlayer(previous);
      setError(cause instanceof ApiClientError ? cause.message : 'Could not update profile visibility.');
    } finally {
      setVisibilitySaving(false);
    }
  }

  async function openExternal(url: string) {
    try {
      await Linking.openURL(url);
    } catch {
      setError('Could not open that page. Check your connection and try again.');
    }
  }

  async function unblock(block: UserBlock) {
    if (unblockingUserId !== null) return;
    setUnblockingUserId(block.blockedUserId);
    setBlocksError(null);
    try {
      await api.unblockUser(block.blockedUserId);
      setBlocks((current) => current.filter(
        (candidate) => candidate.blockedUserId !== block.blockedUserId,
      ));
    } catch (cause) {
      if (isSignedOut(cause)) { leaveToChoices(); return; }
      setBlocksError(cause instanceof ApiClientError
        ? cause.message
        : `Could not unblock ${block.displayName}.`);
    } finally {
      setUnblockingUserId(null);
    }
  }

  // CV-196. Keep the account actions out of the first frame. Rendering them beneath a small
  // placeholder made every control jump when the profile fields arrived; a resolved account is
  // now the single boundary at which the settings surface appears.
  if (loading) {
    return (
      <Screen placeholder>
        <View style={styles.pinnedRow}>
          <BackButton />
        </View>
        <ThemedText type="caption" themeColor="primary">ACCOUNT</ThemedText>
        <LoadingBall label="Loading account…" />
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={styles.pinnedRow}>
        <BackButton />
      </View>

      <ThemedText type="caption" themeColor="primary">ACCOUNT</ThemedText>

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
            disabled={controls.fieldsDisabled}
            onChange={(patch) => setForm({ ...form, ...patch })}
            onTogglePosition={(position) =>
              setForm({ ...form, positions: togglePosition(form.positions, position) })}
          />
          {/* Absent rather than disabled-and-explained when nothing has changed: `update`
              is null exactly then, and a Save that is always tappable would report success
              for an operation that did nothing. Present and disabled while invalid, because
              there the reader has made an edit and the per-field message says why. */}
          {controls.saveVisible && (
            <ActionButton
              label={saving ? 'Saving…' : 'Save changes'}
              disabled={controls.saveDisabled}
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
      <AccountActionButton
        action="signOut"
        label={pending ? 'Signing out…' : 'Sign out'}
        disabled={controls.signOutDisabled}
        onPress={signOut}
      />

      {error && (
        <ThemedText accessibilityRole="alert" themeColor="warning">
          {error}
        </ThemedText>
      )}

      {/*
        **The mode switch, above the notification controls because it governs them — owner, §7.**

        *"I think mode switch is what I want"*, and the decision it settles is that one account holds
        both roles rather than splitting into two logins. So it sits with identity, not in a menu.

        **It is absent for almost everybody.** `canOrganize` is the server's answer, and §7 is
        explicit that everybody else's app stays exactly what it is today — which is what stops this
        becoming noise for the players who will never organise anything.

        **Switching states what goes quiet and what does not, together.** A missed at-risk match is
        invisible until somebody's evening collapses; that is the one failure this feature could cause
        and never be blamed for, so the promise is on screen at the moment of choosing.
      */}
      {player && showsModeSwitch(player) && (() => {
        const mode = player.appMode ?? 'playing';
        const copy = modeSwitchCopy(mode);
        return (
          <View style={styles.help}>
            <ThemedText type="caption" themeColor="primary">MODE</ThemedText>
            <ThemedText type="section">{`${modeName(mode)} mode`}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">{copy.goesQuiet}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">{copy.keeps}</ThemedText>
            <ActionButton
              label={modeSaving ? 'Switching…' : copy.label}
              tone="secondary"
              disabled={modeSaving || saving || pending}
              onPress={() => { void switchMode(copy.target); }}
            />
          </View>
        );
      })()}

      {player && (
        <View style={[styles.notificationCard, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
          <View style={styles.notificationCopy}>
            <ThemedText type="caption" themeColor="primary">MATCH NOTIFICATIONS</ThemedText>
            <ThemedText type="section">Keep me updated</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              New balls, lock status, lineups, cancellations, and kickoff reminders.
            </ThemedText>
          </View>
          <Switch
            accessibilityLabel="Match notifications"
            accessibilityHint="Receive important match updates and kickoff reminders"
            value={player.matchNotificationsEnabled}
            disabled={saving || pending}
            onValueChange={(value) => void setMatchNotifications(value)}
            trackColor={{ false: theme.backgroundSelected, true: theme.primary }}
            thumbColor={player.matchNotificationsEnabled ? theme.onPrimary : theme.textSecondary}
          />
        </View>
      )}

      {player && (
        <View style={[styles.notificationCard, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
          <View style={styles.notificationCopy}>
            <ThemedText type="caption" themeColor="primary">CROSS-SQUAD RATINGS</ThemedText>
            <ThemedText type="section">Let opponents rate me</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Opponents' ratings count toward your player rating. Their names are shown with the other raters after the rating window closes.
            </ThemedText>
          </View>
          <Switch
            accessibilityLabel="Cross-squad ratings"
            accessibilityHint="Let opponents submit ratings that count toward your player rating"
            value={player.allowCrossSquadRatings}
            disabled={saving || pending}
            onValueChange={(value) => void setCrossSquadRatings(value)}
            trackColor={{ false: theme.backgroundSelected, true: theme.primary }}
            thumbColor={player.allowCrossSquadRatings ? theme.onPrimary : theme.textSecondary}
          />
        </View>
      )}

      {player?.supportsSquadMatchSettings && (
        <View style={[styles.notificationCard, styles.lineupViewCard, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
          <View style={styles.notificationCopy}>
            <ThemedText type="caption" themeColor="primary">LINEUP VIEW</ThemedText>
            <ThemedText type="section">When both squads share lineups</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Show me both squads or only ours by default. You can still change one match at a time.
            </ThemedText>
          </View>
          <View accessibilityRole="radiogroup" style={styles.lineupViewChoices}>
            {([
              ['both', 'Both squads'],
              ['ours', 'Only ours'],
            ] as const).map(([mode, label]) => {
              const selected = (player.lineupViewMode ?? 'both') === mode;
              return (
                <ActionButton
                  key={mode}
                  // Owner, 2026-09-15: the selected choice is the green box, as on the match screen, not a check mark.
                  label={label}
                  tone={selected ? 'primary' : 'secondary'}
                  accessibilityRole="radio"
                  accessibilityLabel={`${label}${selected ? ', selected' : ''}`}
                  accessibilityState={{ checked: selected }}
                  style={styles.lineupViewChoice}
                  disabled={saving || pending}
                  onPress={() => { void setDefaultLineupView(mode); }}
                />
              );
            })}
          </View>
        </View>
      )}

      {player && (
        <View style={[styles.notificationCard, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
          <View style={styles.notificationCopy}>
            <ThemedText type="caption" themeColor="primary">PROFILE VISIBILITY</ThemedText>
            <ThemedText type="section">Public profile</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              When off, only squadmates can find or open your profile. Shared match links show others only your first name.
            </ThemedText>
          </View>
          <Switch
            accessibilityLabel="Public profile"
            accessibilityHint="Let players outside your squads find and open your profile"
            value={player.visibility === 'public'}
            disabled={saving || pending}
            onValueChange={(value) => void setProfileVisibility(value)}
            trackColor={{ false: theme.backgroundSelected, true: theme.primary }}
            thumbColor={player.visibility === 'public' ? theme.onPrimary : theme.textSecondary}
          />
        </View>
      )}

      {/*
        CV-51. The theme control's home. `app-tabs.web.tsx` was the only thing mounting
        `ThemeToggle`, and React Native never resolves a `.web.tsx` on a phone, so light
        mode was built, persisted and unreachable from the device.

        **Gated on `persists`, and that gate is currently closed on native.** The toggle
        already hides itself when a choice would not survive a restart, so mounting it
        alone would have added an "APPEARANCE" heading with nothing beneath it — a stranded
        label is worse than the missing control it advertises. The section appears when the
        preference can actually be stored, which is true on Expo web today and becomes true
        on device the moment `createDefaultThemeStore` learns about `expo-secure-store`.

        **So this commit does not by itself put light mode on the owner's phone**, and the
        register row stays open saying so. See the CV-51 board entry: `expo-secure-store` is
        already a dependency and already used by `auth-session-provider.tsx`, but
        `lib/theme-store.ts` still falls back to the session-only store — and that file is
        the theme *mechanism*, which §11 assigns to Claude New.
      */}
      {themePersists && (
        <View style={styles.appearance}>
          <ThemedText type="caption" themeColor="primary">APPEARANCE</ThemedText>
          <View style={styles.appearanceRow}>
            {/* Named, because the mark alone says which theme you are in and not what the
                row is for. The toggle carries its own spoken label for the state. */}
            <ThemedText themeColor="textSecondary">Theme</ThemedText>
            <ThemeToggle />
          </View>
        </View>
      )}

      {player && (
        <BlockedPlayersSection
          blocks={blocks}
          loading={blocksLoading}
          pendingUserId={unblockingUserId}
          error={blocksError}
          onUnblock={(block) => { void unblock(block); }}
        />
      )}

      {/*
        **The update dialogs, on a screen that can never show them for real — owner, 2026-09-23:**
        "I would love to observe those screens functionality once merged somehow". CV-181's gate only
        fires on a native launch against a server policy, so neither the browser demo nor an
        up-to-date phone will ever draw it. This previews the real component with made-up props.

        **Demo only.** `mode === 'guest'` is the same gate the fictional-data chip uses, so it cannot
        appear on anybody's real account.
      */}
      {mode === 'guest' && (
        <View style={styles.help}>
          <ThemedText type="caption" themeColor="primary">UPDATE DIALOGS · DEMO</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            What an out-of-date app sees. The blocked one cannot be dismissed — not by the backdrop, not by the back button.
          </ThemedText>
          {([
            ['Blocked', { gate: 'blocked' as const, updateUrl: 'https://apps.apple.com/app/id0000000000' }],
            ['Blocked · no store link', { gate: 'blocked' as const, updateUrl: null }],
            ['Nudge', { gate: 'nudge' as const, updateUrl: 'https://apps.apple.com/app/id0000000000' }],
            ['Nudge · the store refused', { gate: 'nudge' as const, updateUrl: 'https://apps.apple.com/app/id0000000000', updateError: 'Could not open the App Store. Search for Calvin Ballers instead.' }],
          ] as const).map(([label, props]) => (
            <ActionButton
              key={label}
              label={label}
              tone="secondary"
              onPress={() => setUpdatePreview(props)}
            />
          ))}
        </View>
      )}
      {updatePreview !== null && (
        <ClientUpdateGateScreen
          {...updatePreview}
          onUpdate={() => setUpdatePreview(null)}
          onDismiss={() => setUpdatePreview(null)}
        />
      )}

      {/*
        **The organiser screens, before the seat has a way in — owner, 2026-09-23:** *"how do I see
        screens you built"*. Arranging a fixture lives in organising mode, and the mode switch is
        still being built, so until it lands `/arrange` has no entry point on any tab and a typed
        URL cannot reach it either: experience mode is held in memory, so a reload returns to the
        entry screen.

        **Demo only**, the same `mode === 'guest'` gate as the dialogs above, and it goes when the
        mode switch gives these screens their real home.
      */}
      {mode === 'guest' && (
        <View style={styles.help}>
          <ThemedText type="caption" themeColor="primary">ORGANISER SCREENS · DEMO</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Being built now. A neutral organiser arranges a fixture between two squads and does not play in it.
          </ThemedText>
          <ActionButton label="Arrange a fixture" tone="secondary" onPress={() => router.push('/arrange')} />
        </View>
      )}

      {/*
        **Owner, 2026-09-23: somewhere to say what is wrong.** *"the app is fresh and there may just
        be things I don't notice in testing."* Above Help and policies deliberately: those are pages
        to read, this is the one control on the screen that answers back.
      */}
      <View style={styles.help}>
        <ThemedText type="caption" themeColor="primary">SOMETHING WRONG?</ThemedText>
        <ActionButton
          label="Report a bug or ask for something"
          tone="secondary"
          onPress={() => router.push('/feedback')}
        />
      </View>

      <View style={styles.help}>
        <ThemedText type="caption" themeColor="primary">HELP &amp; POLICIES</ThemedText>
        {/*
          CV-102. Unconditional, unlike the APPEARANCE section above — this always has
          something to open, where ThemeToggle hides when a choice would not persist.
          `?replay=1` tells the tour screen to return here rather than to Home when it
          finishes, so replaying from Account does not strand you on the home screen.
        */}
        <ActionButton
          label="Show me around"
          tone="secondary"
          accessibilityLabel="Replay the feature walkthrough"
          onPress={() => router.push('/tour?replay=1' as never)}
        />
        <ActionButton
          label="Support"
          tone="secondary"
          onPress={() => { void openExternal(SUPPORT_URL); }}
        />
        <ActionButton
          label="Privacy policy"
          tone="secondary"
          onPress={() => { void openExternal(PRIVACY_URL); }}
        />
        <ActionButton
          label="Community standards"
          tone="secondary"
          onPress={() => { void openExternal(COMMUNITY_STANDARDS_URL); }}
        />
        {/*
          Last of the four, because it is the one somebody reaches for least often — and present at
          all because the app is built on what players write. The site page states who owns that;
          leaving it only on the website would mean the answer exists where nobody thinks to look.
        */}
        <ActionButton
          label="Copyright"
          tone="secondary"
          onPress={() => { void openExternal(COPYRIGHT_URL); }}
        />
      </View>

      {/*
        CV-57. **Account deletion, which this comment has been promising since CB-31** — it said
        the list below was empty because deletion "needs the endpoint from QUESTIONS.md §5b".
        The endpoint landed in `f145bf2` and the contract entry in `9f6cc7f`, so the reason
        expired and the control replaces the note about its absence.

        Last on the screen and separated from the rest, because it is the one thing here that
        cannot be undone. Sign-out sits above it and the two must not be adjacent peers — §5b's
        decision is immediate deletion with no grace period, which makes a mis-tap unrecoverable
        in a way nothing else on this screen is.

        It routes rather than acting: the destructive step is behind a screen that names the
        four consequences, which is what "immediate" was decided *with* rather than despite.

        Match notification preferences now live above as a first-class setting. The stored
        field and partial profile endpoint already existed; this screen was the missing seam.
      */}
      <View style={styles.danger}>
        <ThemedText type="caption" themeColor="textSecondary">
          Deleting your account removes your name from this squad. It cannot be undone.
        </ThemedText>
        {/*
          **`danger` — CV-80, kept at full weight on 2026-08-19 rather than softened to match
          "Cancel this ball".** This only opens the flow, and the caption directly above it
          already says the thing cannot be undone. A control whose own label says irreversible
          should not share a colour with "Try again" — and unlike calling a ball off, there is
          no coming back from this one, so it keeps the tier "Yes, call it off" moved off.
        */}
        <AccountActionButton
          action="deleteAccount"
          label="Delete account"
          onPress={() => router.push('/delete-account' as never)}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  danger: { gap: Spacing.one, marginTop: Spacing.two },
  pinnedRow: { flexDirection: 'row' },
  identity: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  appearance: { gap: Spacing.one },
  help: { gap: Spacing.one, marginTop: Spacing.two },
  // `space-between` so the control sits at the trailing edge, where every other tappable
  // thing on a settings row lives, rather than crowding the word it belongs to.
  appearanceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  notificationCard: {
    minHeight: 104,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    padding: Spacing.three,
    borderWidth: 1,
    borderRadius: 16,
  },
  notificationCopy: { flex: 1, gap: Spacing.one },
  lineupViewCard: { flexDirection: 'column', alignItems: 'stretch' },
  lineupViewChoices: { flexDirection: 'row', gap: Spacing.one },
  lineupViewChoice: { flex: 1 },
});
