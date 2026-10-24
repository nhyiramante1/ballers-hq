import type { MyProfile, UserBlock } from '@campus-ball/shared/contract';
import {
  APP_NAME,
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
import { SettingsGroup, SettingsRow } from '@/components/account/settings-group';
import { FeedbackEntry } from '@/components/ui/feedback-entry';
import { InviteCodeSection } from '@/components/referrals/invite-code-section';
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
import { useWideWebLayout } from '@/hooks/use-wide-web-layout';
import { useAuthClient } from '@/providers/auth-session-provider';
import { useThemePreference } from '@/providers/theme-preference-provider';
import type { AppMode } from '@campus-ball/shared/contract';
import { isSignedOut } from '@/view-models/sign-in';
import { modeName, modeSwitchCopy, modeSwitchRefusal, showsModeSwitch } from '@/view-models/app-mode-switch';
import { showsPlayerSettings } from '@/view-models/organiser-account';
import { notificationSettingsSummary } from '@/view-models/notification-settings';
import { tourAppliesTo } from '@/view-models/tour';
import { ClientUpdateGateScreen } from '@/components/client-update-gate';
import { useAppMode } from '@/providers/app-mode-provider';
import { useExperienceMode } from '@/providers/experience-mode-provider';
import { ProfileWideContext } from '@/components/profile/profile-wide-context';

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
/**
 * `asTab`: organising mode shows this screen as its third tab (owner, 2026-09-26), where there is
 * nothing behind it to go back to, so the back arrow is left out.
 */
export default function AccountScreen({ asTab = false }: { asTab?: boolean } = {}) {
  const api = useMatchApi();
  const authClient = useAuthClient();
  const { mode, returnToChoices } = useExperienceMode();
  const { appMode, setAppMode } = useAppMode();
  const theme = useTheme();
  const wideWeb = useWideWebLayout();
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
  const [notificationSaving] = useState(false);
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
  const [dayRatingSaving, setDayRatingSaving] = useState(false);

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
    // Resetting the experience unmounts this product tree. ExperienceRoot owns the resulting
    // `/entry` replace; dispatching dismissAll here sends POP_TO_TOP to the tab navigator just as
    // it is disappearing, which React Navigation reports as an unhandled action in development.
    returnToChoices();
  }, [returnToChoices]);

  async function save() {
    // Guarded here as well as by `disabled`, because a disabled prop is a rendering
    // concern and this is the function that writes.
    if (!update || saving || notificationSaving || crossSquadRatingSaving || lineupViewSaving || visibilitySaving || dayRatingSaving) return;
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
      const saved = await api.updateProfile({ appMode: target });
      setPlayer(saved);
      setAppMode(saved.appMode ?? target);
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
      !player || dayRatingSaving || crossSquadRatingSaving || notificationSaving || lineupViewSaving || visibilitySaving || saving ||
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
      !player || dayRatingSaving || !player.supportsSquadMatchSettings || lineupViewSaving ||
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
    if (!player || visibilitySaving || notificationSaving || crossSquadRatingSaving || lineupViewSaving || saving || dayRatingSaving || player.visibility === visibility) return;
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

  async function setDayRatingVisibility(value: boolean) {
    if (!player || dayRatingSaving || saving || pending || visibilitySaving || crossSquadRatingSaving || lineupViewSaving) return;
    setDayRatingSaving(true);
    setError(null);
    try {
      // Privacy is acknowledged by the server before the switch changes. A missing migration refuses clearly.
      const saved = await api.updateProfile({ showDayRating: value });
      if (saved.showDayRating !== value) {
        setError('This server cannot save match rating visibility yet. Please try again after the server update.');
        return;
      }
      setPlayer(saved);
    } catch (cause) {
      if (isSignedOut(cause)) { leaveToChoices(); return; }
      setError(cause instanceof ApiClientError ? cause.message : 'Could not update match rating visibility.');
    } finally {
      setDayRatingSaving(false);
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
      <Screen placeholder wideLayout={asTab}>
        {!asTab && (
          <View style={styles.pinnedRow}>
            <BackButton />
          </View>
        )}
        <ThemedText type="caption" themeColor="primary">ACCOUNT</ThemedText>
        <LoadingBall label="Loading account…" />
      </Screen>
    );
  }

  /*
    **The page, grouped by what each setting is about — owner 2026-09-25.** It had grown one
    oversized card per switch, each titled twice (a caption and a heading), a loud Sign out in the
    middle of the page, and five full-width buttons for links. Now: who you are and signing out at the
    top, your details, then Notifications, Privacy, Matches, Appearance, Help — rows in titled groups —
    and deleting the account last and alone. Behaviour is unchanged; every control calls what it
    called before.
  */
  const switchColours = (on: boolean) => ({
    trackColor: { false: theme.backgroundSelected, true: theme.primary },
    thumbColor: on ? theme.onPrimary : theme.textSecondary,
  });

  return (
    <Screen
      wideLayout={asTab}
      wideContext={asTab && player ? (
        <ProfileWideContext
          profile={player}
          mode={player.appMode ?? appMode}
          modeDisabled={modeSaving || saving || pending}
          modeSaving={modeSaving}
          showAccount={false}
          showReliability={false}
          showTour={false}
          onSwitchMode={(target) => { void switchMode(target); }}
        />
      ) : undefined}>
      {asTab && <FeedbackEntry placement="profile" />}
      {player && <InviteCodeSection />}
      {!asTab && (
        <View style={styles.pinnedRow}>
          <BackButton />
        </View>
      )}

      <View style={styles.heading}>
        <ThemedText type="caption" themeColor="primary">ACCOUNT</ThemedText>
        <View style={styles.identity}>
          {player ? (
            <>
            <Avatar displayName={player.displayName} avatarUrl={player.avatarUrl} size="md" />
            {/* Named, because "sign out" without saying out of what is a question the screen
                should not make anyone answer from memory — and more so once a person can be
                in more than one squad. Beside the name for the same reason. */}
            <ThemedText type="section" style={styles.identityName} numberOfLines={1}>{player.displayName}</ThemedText>
            </>
          ) : (
            // A failed profile read must not trap the session: the old page always kept Sign out.
            <ThemedText type="section" style={styles.identityName}>Account</ThemedText>
          )}
          {/* No confirmation, on the owner's instruction: signing out is reversible. Kept well
              away from Delete account, which is at the other end of the page (CV-57). */}
          <AccountActionButton
            action="signOut"
            label={pending ? 'Signing out…' : 'Sign out'}
            disabled={controls.signOutDisabled}
            onPress={signOut}
          />
        </View>
      </View>

      {error && (
        <ThemedText accessibilityRole="alert" themeColor="warning">
          {error}
        </ThemedText>
      )}

      {form && player && (
        <>
          <ProfileFields
            form={form}
            errors={errors}
            disabled={controls.fieldsDisabled}
            playerFields={showsPlayerSettings(appMode)}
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

      {/*
        **The mode switch, above the notification controls because it governs them — owner, §7.**
        One account holds both roles, so it sits with identity rather than in a menu. **Absent for
        almost everybody:** `canOrganize` is the server's answer, and everybody else's app stays
        exactly what it is. Switching says what goes quiet and what does not, together, at the moment
        of choosing — a missed at-risk match is the one failure this feature could cause.
      */}
      {player && !(asTab && wideWeb) && showsModeSwitch(player) && (() => {
        const current = player.appMode ?? 'playing';
        const copy = modeSwitchCopy(current);
        return (
          <SettingsGroup title="MODE">
            <SettingsRow title={`${modeName(current)} mode`} detail={copy.current}>
              <ThemedText type="small" themeColor="textSecondary">{copy.goesQuiet}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">{copy.keeps}</ThemedText>
              <ActionButton
                label={modeSaving ? 'Switching…' : copy.label}
                tone="secondary"
                disabled={modeSaving || saving || pending}
                onPress={() => { void switchMode(copy.target); }}
              />
            </SettingsRow>
          </SettingsGroup>
        );
      })()}

      {player && (
        <SettingsGroup title="NOTIFICATIONS">
          <SettingsRow
            title="Notifications"
            detail={notificationSettingsSummary(player)}
            onPress={() => router.push('/notifications' as never)}
          />
        </SettingsGroup>
      )}

      {/* Owner, 2026-09-26: an organiser is not a player — privacy here is about the player profile. */}
      {player && showsPlayerSettings(appMode) && (
        <SettingsGroup title="PRIVACY">
          <SettingsRow
            title="Show my match rating to others"
            detail="When off, others see your place in the day's ranking but not your score."
            trailing={<Switch accessibilityLabel="Show my match rating to others"
              accessibilityHint="When off, others see your place in the day's ranking but not your score."
              value={player.showDayRating !== false} disabled={saving || pending || dayRatingSaving || visibilitySaving || crossSquadRatingSaving || lineupViewSaving}
              onValueChange={value => void setDayRatingVisibility(value)} {...switchColours(player.showDayRating !== false)} />}
          />
          <SettingsRow
            title="Public profile"
            detail="When off, only squadmates can find or open your profile. Shared match links show others only your first name."
            trailing={(
              <Switch
                accessibilityLabel="Public profile"
                accessibilityHint="Let players outside your squads find and open your profile"
                value={player.visibility === 'public'}
                disabled={saving || pending}
                onValueChange={(value) => void setProfileVisibility(value)}
                {...switchColours(player.visibility === 'public')}
              />
            )}
          />
          <SettingsRow
            title="Let opponents rate me"
            detail="Opponents' ratings count toward your player rating. Their names are shown with the other raters after the rating window closes."
            trailing={(
              <Switch
                accessibilityLabel="Cross-squad ratings"
                accessibilityHint="Let opponents submit ratings that count toward your player rating"
                value={player.allowCrossSquadRatings}
                disabled={saving || pending}
                onValueChange={(value) => void setCrossSquadRatings(value)}
                {...switchColours(player.allowCrossSquadRatings)}
              />
            )}
          />
        </SettingsGroup>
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

      {player?.supportsSquadMatchSettings && showsPlayerSettings(appMode) && (
        <SettingsGroup title="MATCHES">
          <SettingsRow
            title="When both squads share lineups"
            detail="Show me both squads or only ours by default. You can still change one match at a time.">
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
          </SettingsRow>
        </SettingsGroup>
      )}

      {/*
        CV-51. The theme control's home on a phone. Gated on `persists`: the toggle hides itself
        when a choice would not survive a restart, and a group with nothing in it is a stranded
        label, worse than the missing control it advertises.
      */}
      {/* The wide tab bar owns the same toggle while Account is a tab. Stack Account keeps this
          group, and narrow web/native still need it here, so the suppression is exactly the
          intersection of `asTab` and the wide shell rather than a route or platform guess. */}
      {themePersists && !(asTab && wideWeb) && (
        <SettingsGroup title="APPEARANCE">
          <SettingsRow title="Theme" trailing={<ThemeToggle />} />
        </SettingsGroup>
      )}

      {/*
        **Owner, 2026-09-23: somewhere to say what is wrong.** *"the app is fresh and there may just
        be things I don't notice in testing."* Above Help and policies deliberately: those are pages
        to read, this is the one control on the screen that answers back.
      */}
      {!(asTab && wideWeb) && (
        <SettingsGroup title="SOMETHING WRONG?">
          <SettingsRow title="Send feedback" onPress={() => router.push('/feedback')} />
        </SettingsGroup>
      )}

      {/*
        CV-102 and the policy pages. Rows rather than five full-width buttons: these are places to
        go, read rarely, and each weighed as much as Save. `?replay=1` tells the tour to return here
        rather than to Home when it finishes. Copyright last — the one reached for least.
      */}
      <SettingsGroup title="HELP & POLICIES">
        {/* #11: the walkthrough is the player one — an organiser has no organiser tour yet. */}
        {tourAppliesTo(appMode) && (
          <SettingsRow
            title="Show me around"
            accessibilityLabel="Replay the feature walkthrough"
            onPress={() => router.push('/tour?replay=1' as never)}
          />
        )}
        <SettingsRow title="Support" accessibilityRole="link" onPress={() => { void openExternal(SUPPORT_URL); }} />
        <SettingsRow title="Privacy policy" accessibilityRole="link" onPress={() => { void openExternal(PRIVACY_URL); }} />
        <SettingsRow title="Community standards" accessibilityRole="link" onPress={() => { void openExternal(COMMUNITY_STANDARDS_URL); }} />
        <SettingsRow title="Copyright" accessibilityRole="link" onPress={() => { void openExternal(COPYRIGHT_URL); }} />
      </SettingsGroup>

      {/*
        **Demo only** — `mode === 'guest'`, the gate the fictional-data chip uses, so neither section
        can appear on a real account. The update dialogs (owner, 2026-09-23: "I would love to observe
        those screens") only fire on a native launch against a server policy, so the demo previews the
        real component with made-up props. The organiser entry exists because `/arrange` has no other
        way in until the mode switch gives it a home.
      */}
      {mode === 'guest' && (
        <SettingsGroup
          title="UPDATE DIALOGS · DEMO"
          footnote="What an out-of-date app sees. The blocked one cannot be dismissed — not by the backdrop, not by the back button.">
          {([
            ['Blocked', { gate: 'blocked' as const, updateUrl: 'https://apps.apple.com/app/id0000000000' }],
            ['Blocked · no store link', { gate: 'blocked' as const, updateUrl: null }],
            ['Nudge', { gate: 'nudge' as const, updateUrl: 'https://apps.apple.com/app/id0000000000' }],
            ['Nudge · the store refused', { gate: 'nudge' as const, updateUrl: 'https://apps.apple.com/app/id0000000000', updateError: `Could not open the App Store. Search for ${APP_NAME} instead.` }],
          ] as const).map(([label, props]) => (
            <SettingsRow key={label} title={label} onPress={() => setUpdatePreview(props)} />
          ))}
        </SettingsGroup>
      )}
      {updatePreview !== null && (
        <ClientUpdateGateScreen
          {...updatePreview}
          onUpdate={() => setUpdatePreview(null)}
          onDismiss={() => setUpdatePreview(null)}
        />
      )}
      {mode === 'guest' && (
        <SettingsGroup
          title="ORGANISER SCREENS · DEMO"
          footnote="Being built now. A neutral organiser arranges a fixture between two squads and does not play in it.">
          <SettingsRow title="Arrange a fixture" onPress={() => router.push('/arrange')} />
        </SettingsGroup>
      )}

      {/*
        CV-57. Account deletion — last on the screen and on its own, because it is the one thing here
        that cannot be undone. It routes rather than acting: the destructive step is behind a screen
        that names the consequences, which is what "immediate" was decided *with* rather than despite.
        `danger` (CV-80): a control whose own caption says irreversible keeps the strongest tier.
      */}
      <View style={styles.danger}>
        <ThemedText type="caption" themeColor="textSecondary">
          Deleting your account removes your name from this squad. It cannot be undone.
        </ThemedText>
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
  danger: { gap: Spacing.one, marginTop: Spacing.three },
  pinnedRow: { flexDirection: 'row' },
  heading: { gap: Spacing.one },
  identity: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  // Takes the room left over, so a long name truncates rather than pushing Sign out off the row.
  identityName: { flex: 1, minWidth: 0 },
  lineupViewChoices: { flexDirection: 'row', gap: Spacing.one },
  lineupViewChoice: { flex: 1 },
});
