import { CURRENT_ONBOARDING_VERSION } from '@campus-ball/shared/config';
import { deviceTimeZone } from '@campus-ball/shared/time';
import type { MyProfile, ReferralSummary, Squad, SquadInvitation, SquadSearchResult } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { ProfileFields } from '@/components/account/profile-fields';
import { InviteField } from '@/components/referrals/invite-field';
import { readPendingReferral, writePendingReferral } from '@/lib/pending-referral-store';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { LoadingBall } from '@/components/ui/loading-ball';
import { Screen } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { useTheme } from '@/hooks/use-theme';
import { writeSelectedSquad } from '@/lib/selected-squad-store';
import {
  profileFormErrors,
  profileFormFrom,
  profileUpdateFrom,
  togglePosition,
  type ProfileForm,
} from '@/view-models/profile-edit';
import {
  canCompleteOnboarding,
  needsOnboarding,
  onboardingStepCount,
  onboardingStepNumber,
  type OnboardingStep,
} from '@/view-models/onboarding';
import { tourAppliesTo } from '@/view-models/tour';
import { squadNameRefusal } from '@/view-models/squads';

export default function OnboardingScreen() {
  const api = useMatchApi();
  const theme = useTheme();
  const [step, setStep] = useState<OnboardingStep>('identity');
  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [form, setForm] = useState<ProfileForm | null>(null);
  const [squads, setSquads] = useState<Squad[]>([]);
  const [invitations, setInvitations] = useState<SquadInvitation[]>([]);
  const [popular, setPopular] = useState<SquadSearchResult[]>([]);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SquadSearchResult[]>([]);
  const [newSquadName, setNewSquadName] = useState('');
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [referral, setReferral] = useState<ReferralSummary | null>(null);
  const [inviteCode, setInviteCode] = useState('');

  const loadMembership = useCallback(async () => {
    const [mine, waiting] = await Promise.all([api.listMySquads(), api.listMyInvitations()]);
    setSquads(mine);
    setInvitations(waiting);
  }, [api]);

  useEffect(() => {
    let active = true;
    Promise.all([api.referral(), readPendingReferral()]).then(([value, saved]) => {
      if (active) { setReferral(value); setInviteCode(saved ?? ''); }
    }).catch(() => { /* Optional attribution cannot block account setup before rollout. */ });
    Promise.all([api.me(), api.listMySquads(), api.listMyInvitations(), api.popularSquads()])
      .then(([mine, memberships, waiting, topSquads]) => {
        if (!active) return;
        if (!needsOnboarding(mine.onboardingVersion)) {
          router.replace('/');
          return;
        }
        setProfile(mine);
        setForm(profileFormFrom(mine));
        setSquads(memberships);
        setInvitations(waiting);
        setPopular(topSquads);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof ApiClientError ? cause.message : 'Could not start setup.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [api]);

  const mode = profile?.appMode ?? 'playing';
  const organising = mode === 'organizing';

  async function saveIdentity() {
    if (!profile || !form || profileFormErrors(form).length > 0) return;
    setPending(true);
    setError(null);
    try {
      if (referral?.canApply && inviteCode.trim()) {
        const savedReferral = await api.applyReferral({ code: inviteCode });
        setReferral(savedReferral);
        if (savedReferral.attributed) await writePendingReferral(null);
      }
      const update = profileUpdateFrom(profile, form);
      if (update) {
        const saved = await api.updateProfile(update);
        setProfile(saved);
        setForm(profileFormFrom(saved));
      }
      if (organising) {
        await completeSetup();
        return;
      }
      setStep('squad');
    } catch (cause) {
      setError(cause instanceof ApiClientError ? cause.message : 'Could not save your details.');
    } finally {
      setPending(false);
    }
  }

  async function search() {
    const term = query.trim();
    if (!term) return;
    setPending(true);
    setError(null);
    try {
      setResults(await api.searchSquads(term));
    } catch (cause) {
      setError(cause instanceof ApiClientError ? cause.message : 'Could not search squads.');
    } finally {
      setPending(false);
    }
  }

  async function join(squadId: string) {
    setPending(true);
    setError(null);
    try {
      const joined = await api.joinSquad(squadId);
      await writeSelectedSquad(joined.id);
      await loadMembership();
      setResults((current) => current.filter((candidate) => candidate.id !== squadId));
      setPopular((current) => current.filter((candidate) => candidate.id !== squadId));
    } catch (cause) {
      setError(cause instanceof ApiClientError ? cause.message : 'Could not join that squad.');
    } finally {
      setPending(false);
    }
  }

  async function answerInvitation(invitationId: string, accept: boolean) {
    setPending(true);
    setError(null);
    try {
      await api.respondToInvitation(invitationId, accept);
      await loadMembership();
    } catch (cause) {
      setError(cause instanceof ApiClientError ? cause.message : 'Could not answer that invitation.');
    } finally {
      setPending(false);
    }
  }

  async function createSquad() {
    const refusal = squadNameRefusal(newSquadName);
    if (refusal) { setError(refusal); return; }
    setPending(true);
    setError(null);
    try {
      const created = await api.createSquad({ name: newSquadName.trim(), timezone: deviceTimeZone() ?? undefined });
      await writeSelectedSquad(created.id);
      setNewSquadName('');
      await loadMembership();
    } catch (cause) {
      setError(cause instanceof ApiClientError ? cause.message : 'Could not create that squad.');
    } finally {
      setPending(false);
    }
  }

  async function finish() {
    if (!canCompleteOnboarding(squads.length, mode)) return;
    setPending(true);
    setError(null);
    try {
      await completeSetup();
    } catch (cause) {
      setError(cause instanceof ApiClientError ? cause.message : 'Could not finish setup.');
      setPending(false);
    }
  }

  async function completeSetup() {
    await api.updateProfile({ onboardingVersion: CURRENT_ONBOARDING_VERSION });
    // CV-102. Straight to the tour rather than Home — "shown once after setup completes
    // (first entry to the app, before Home)," per the brief. The tour screen itself
    // routes home when it finishes or is skipped, so this account never lands on Home
    // with the walkthrough still owed to it. #11: an organiser goes straight to the app — the
    // tour is the player one.
    router.replace(tourAppliesTo(mode) ? '/tour' : '/');
  }

  const fieldStyle = {
    color: theme.text,
    borderColor: theme.border,
    backgroundColor: theme.backgroundElement,
  };
  const formErrors = form ? profileFormErrors(form) : [];
  const stepCount = onboardingStepCount(mode);

  return (
    <Screen>
      <View style={styles.progressHeading}>
        <ThemedText type="caption" themeColor="primary">
          SETUP · {onboardingStepNumber(step)} OF {stepCount}
        </ThemedText>
        <View style={styles.progressTrack}>
          <View style={[styles.progressPart, { backgroundColor: theme.primary }]} />
          {stepCount === 2 && (
            <View style={[styles.progressPart, { backgroundColor: step === 'squad' ? theme.primary : theme.border }]} />
          )}
        </View>
      </View>

      {loading && <LoadingBall label="Preparing your setup…" />}
      {error && <ThemedText accessibilityRole="alert" themeColor="warning">{error}</ThemedText>}

      {!loading && step === 'identity' && form && (
        <>
          <View style={styles.heading}>
            <ThemedText type="title">{organising ? 'Set up your profile' : 'Set up your player'}</ThemedText>
            <ThemedText themeColor="textSecondary">
              {organising
                ? 'Squads see this name on the fixtures you run.'
                : 'This is how squadmates will recognise you. Your first selected position is your preferred position.'}
            </ThemedText>
          </View>
          <ProfileFields
            form={form}
            errors={formErrors}
            disabled={pending}
            playerFields={!organising}
            onChange={(patch) => setForm({ ...form, ...patch })}
            onTogglePosition={(position) => setForm({ ...form, positions: togglePosition(form.positions, position) })}
          />
          {referral?.available && referral.canApply && <InviteField value={inviteCode} onChange={setInviteCode} disabled={pending} />}
          {referral?.attributed && <ThemedText type="small" themeColor="textSecondary">Your inviter is saved. Joining any squad counts once.</ThemedText>}
          <ActionButton
            label={pending ? 'Saving…' : organising ? 'Finish setup' : 'Continue to squads'}
            disabled={pending || formErrors.length > 0}
            onPress={() => { void saveIdentity(); }}
          />
        </>
      )}

      {!loading && step === 'squad' && (
        <>
          <View style={styles.heading}>
            <ThemedText type="title">Find your squad</ThemedText>
            <ThemedText themeColor="textSecondary">
              Join an existing group or start one. You need at least one squad before entering the app.
            </ThemedText>
          </View>

          {invitations.length > 0 && (
            <View style={styles.section}>
              <ThemedText type="section">Invitations</ThemedText>
              {invitations.map((invitation) => (
                <View key={invitation.id} style={[styles.card, { borderColor: theme.border }]}>
                  <View style={styles.cardCopy}>
                    <ThemedText type="smallBold">{invitation.squad.name}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {invitation.invitedByName} invited you
                    </ThemedText>
                  </View>
                  <View style={styles.actions}>
                    <ActionButton label="Join" disabled={pending} onPress={() => { void answerInvitation(invitation.id, true); }} />
                    <ActionButton label="Decline" tone="secondary" disabled={pending} onPress={() => { void answerInvitation(invitation.id, false); }} />
                  </View>
                </View>
              ))}
            </View>
          )}

          {squads.length > 0 && (
            <View style={styles.section}>
              <ThemedText type="section">You’re in</ThemedText>
              {squads.map((squad) => (
                <View key={squad.id} style={[styles.card, { borderColor: theme.primary }]}>
                  <View style={styles.cardCopy}>
                    <ThemedText type="smallBold">{squad.name}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">{squad.memberCount} members</ThemedText>
                  </View>
                  <ThemedText type="caption" themeColor="primary">JOINED ✓</ThemedText>
                </View>
              ))}
            </View>
          )}

          {/*
            CV-135. Owner: people were creating a duplicate "Mandem FC" not knowing the real
            one already existed. Placed before Search and Start, not after — the point is to
            put the real squad in front of someone before they decide to type a name or tap
            Create, not to give them one more list to find on their own.
          */}
          {popular.length > 0 && (
            <View style={styles.section}>
              <ThemedText type="section">Popular squads</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Join one of these instead of starting a duplicate, if one already looks right.
              </ThemedText>
              {popular.map((squad) => (
                <View key={squad.id} style={[styles.card, { borderColor: theme.border }]}>
                  <View style={styles.cardCopy}>
                    <ThemedText type="smallBold">{squad.name}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">@{squad.handle} · {squad.memberCount} {squad.memberCount === 1 ? 'member' : 'members'}</ThemedText>
                  </View>
                  <ActionButton label="Join" disabled={pending} onPress={() => { void join(squad.id); }} />
                </View>
              ))}
            </View>
          )}

          <View style={styles.section}>
            <ThemedText type="section">Search for a squad</ThemedText>
            <TextInput
              accessibilityLabel="Search squads during setup"
              value={query}
              onChangeText={setQuery}
              onSubmitEditing={() => { void search(); }}
              placeholder="Squad name"
              placeholderTextColor={theme.textSecondary}
              style={[styles.field, fieldStyle]}
            />
            <ActionButton label={pending ? 'Working…' : 'Search'} tone="secondary" disabled={pending} onPress={() => { void search(); }} />
            {results.map((result) => (
              <View key={result.id} style={[styles.card, { borderColor: theme.border }]}>
                <View style={styles.cardCopy}>
                  <ThemedText type="smallBold">{result.name}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">@{result.handle} · {result.memberCount} members</ThemedText>
                </View>
                <ActionButton label="Join" disabled={pending} onPress={() => { void join(result.id); }} />
              </View>
            ))}
          </View>

          <View style={styles.section}>
            <ThemedText type="section">Start a new squad</ThemedText>
            <TextInput
              accessibilityLabel="New squad name during setup"
              value={newSquadName}
              onChangeText={setNewSquadName}
              placeholder="Your squad name"
              placeholderTextColor={theme.textSecondary}
              style={[styles.field, fieldStyle]}
            />
            <ActionButton label="Create squad" tone="secondary" disabled={pending} onPress={() => { void createSquad(); }} />
          </View>

          {!canCompleteOnboarding(squads.length) && (
            <ThemedText type="small" themeColor="textSecondary">
              Join or create one squad to finish setup.
            </ThemedText>
          )}
          <ActionButton
            label={pending ? 'Finishing…' : 'Finish setup'}
            disabled={pending || !canCompleteOnboarding(squads.length)}
            onPress={() => { void finish(); }}
          />
          <ActionButton label="Back to player details" tone="secondary" disabled={pending} onPress={() => setStep('identity')} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  progressHeading: { gap: Spacing.one },
  progressTrack: { flexDirection: 'row', gap: Spacing.one },
  progressPart: { height: 4, flex: 1, borderRadius: Radius.pill },
  heading: { gap: Spacing.two },
  section: { gap: Spacing.two },
  card: {
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.two,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  cardCopy: { flex: 1, gap: Spacing.half },
  actions: { flexDirection: 'row', gap: Spacing.one },
  field: { minHeight: 48, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.two },
});
