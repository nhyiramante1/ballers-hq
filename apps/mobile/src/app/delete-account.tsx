import type {
  DeleteAccountOutcome,
  MatchSummary,
  OrganizerFixtureDeletionResolution,
} from '@campus-ball/shared/contract';
import { acceptsMatchActions } from '@campus-ball/shared/match-rules';
import { ApiClientError } from '@campus-ball/shared/mock';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { BackButton } from '@/components/ui/back-button';
import { Screen } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { useTheme } from '@/hooks/use-theme';
import { useAuthClient } from '@/providers/auth-session-provider';
import { useExperienceMode } from '@/providers/experience-mode-provider';
import {
  DELETION_CONSEQUENCES,
  canDelete,
  deletionOutcomeLines,
} from '@/view-models/account-deletion';

/**
 * Deleting your account — CV-57's screen half, and the last piece of the App Store gate.
 *
 * Apple requires in-app deletion of any account the app can create. The server half has been
 * there since `f145bf2` and the contract entry since `9f6cc7f`; this is the only reason a person
 * could not actually do it.
 *
 * **A screen rather than a dialog, and that is §5b's decision rather than a layout preference.**
 * The owner chose "immediate, with a confirmation screen that names the consequences" — no grace
 * period, nothing to undo. An alert with two buttons cannot name four consequences, and the
 * absence of a grace period is exactly what makes naming them the only protection there is.
 *
 * ## After it succeeds, the screen stays
 *
 * **The outcome is shown before signing out, and that ordering is the point.** A deletion can
 * hand somebody else's ball to a new host or call it off, and sub-decision 1 says the people
 * affected must be told. This is the half of that the person who caused it can see — and their
 * session is already gone server-side, so if this screen dropped them straight to sign-in the
 * information would be unrecoverable. They read it, then they leave.
 */
export default function DeleteAccountScreen() {
  const api = useMatchApi();
  const authClient = useAuthClient();
  const { returnToChoices } = useExperienceMode();
  const theme = useTheme();
  const [acknowledged, setAcknowledged] = useState(false);
  const [pending, setPending] = useState(false);
  const [outcome, setOutcome] = useState<DeleteAccountOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [organizerFixtures, setOrganizerFixtures] = useState<MatchSummary[] | null>(null);
  const [fixtureChoices, setFixtureChoices] = useState<Record<string, string>>({});

  const loadOrganizerFixtures = useCallback(async () => {
    setError(null);
    setOrganizerFixtures(null);
    try {
      const summaries = await api.listMatches();
      setOrganizerFixtures(summaries.filter(
        (match) => match.viewer.isOrganizer &&
          (match.status === 'draft' || acceptsMatchActions(match.status)),
      ));
    } catch (caught) {
      setError(caught instanceof ApiClientError
        ? caught.message
        : 'Could not check the fixtures you organise.');
    }
  }, [api]);

  useEffect(() => {
    void loadOrganizerFixtures();
  }, [loadOrganizerFixtures]);

  const remove = useCallback(async () => {
    setPending(true);
    setError(null);
    try {
      const organizerFixtureChoices = Object.entries(fixtureChoices).reduce<
        OrganizerFixtureDeletionResolution[]
      >((choices, [matchId, choice]) => {
        if (choice === 'automatic') return choices;
        choices.push(choice === 'cancel'
          ? { matchId, action: 'cancel' }
          : { matchId, action: 'handover', squadId: choice });
        return choices;
      }, []);
      setOutcome(await api.deleteAccount({ organizerFixtures: organizerFixtureChoices }));
    } catch (caught) {
      setError(caught instanceof ApiClientError ? caught.message : 'Could not delete your account.');
    } finally {
      setPending(false);
    }
  }, [api, fixtureChoices]);

  /**
   * Sign-out is a local formality here, not the thing that ends the session — the server already
   * deleted every session row inside the deletion transaction. Calling it anyway clears whatever
   * the client is holding, and its failure must not strand somebody on a screen for an account
   * that no longer exists, so it cannot block the exit.
   */
  const finish = useCallback(async () => {
    try {
      await authClient.signOut();
    } catch {
      // Deliberately swallowed. See above: the account is gone either way.
    }
    /**
     * **The stack is emptied before leaving, and CV-71 is what happens when it is not.**
     *
     * `replace` swaps the top entry only. This screen was pushed from `/account`, so replacing
     * it with `/sign-in` left `/account` underneath — and `signInLanding` sent you *back* when
     * `router.canGoBack()` is true. The owner signed in on a new account and landed on the
     * account screen of the one they had just deleted, still rendering its state because the
     * component had never unmounted.
     *
     * The new destination is the real/demo entry choice, not sign-in. The account is gone, so
     * assuming the reader wants to create another one is no more honest than retaining the old
     * account stack.
     */
    // Same as sign-out (codex-third/sign-out-navigation-tidy): resetting the experience unmounts the
    // product tree and ExperienceRoot replaces the stale route with `/entry`. Dispatching dismissAll
    // first sent POP_TO_TOP to a navigator that was disappearing — a development red box.
    returnToChoices();
  }, [authClient, returnToChoices]);

  if (outcome) {
    const lines = deletionOutcomeLines(outcome);
    return (
      <Screen>
        <ThemedText type="caption" themeColor="primary">ACCOUNT DELETED</ThemedText>
        <ThemedText type="title">Thanks for playing</ThemedText>
        {lines.length === 0 ? (
          <ThemedText themeColor="textSecondary">
            Nothing you were hosting needed handing over.
          </ThemedText>
        ) : (
          <View style={styles.section}>
            <ThemedText themeColor="textSecondary">What happened to the balls you were hosting:</ThemedText>
            {lines.map((line) => (
              <ThemedText key={line}>{line}</ThemedText>
            ))}
          </View>
        )}
        <ActionButton label="Done" onPress={() => { void finish(); }} />
      </Screen>
    );
  }

  return (
    <Screen>
      {/*
        **A visible way back, because the gesture alone was not one.** The owner reported this
        from a device: *"button for going back from the delete account is not there but you can
        swipe to go back so it is there just not with a button."* The swipe worked the whole time;
        an affordance nobody can see is not an affordance.

        Placed at the top and styled `secondary`, which is where every other pushed screen in this
        app puts it — `match/[id].tsx`, `check-in/[id].tsx`, `account.tsx`. A destructive screen is
        the worst place to invent a new convention.

        **"Keep my account" stays at the bottom and is not redundant with this.** They serve
        different moments: this one is *"I opened the wrong thing"*, before reading; that one is
        *"I have read what this does and I am not doing it"*, at the decision. The lower control is
        also the one adjacent to the destructive button, which is where a hand hesitates.
      */}
      <BackButton />
      <ThemedText type="caption" themeColor="primary">ACCOUNT</ThemedText>
      <ThemedText type="title">Delete your account</ThemedText>

      {error && <ThemedText themeColor="warning">{error}</ThemedText>}

      <View style={styles.section}>
        {DELETION_CONSEQUENCES.map((consequence) => (
          <View key={consequence.heading} style={styles.consequence}>
            <ThemedText>{consequence.heading}</ThemedText>
            <ThemedText type="caption" themeColor="textSecondary">{consequence.detail}</ThemedText>
          </View>
        ))}
      </View>

      {organizerFixtures === null ? (
        <ThemedText themeColor="textSecondary">Checking fixtures you organise…</ThemedText>
      ) : organizerFixtures.length > 0 ? (
        <View style={styles.section}>
          <ThemedText type="subtitle">Before you go</ThemedText>
          <ThemedText themeColor="textSecondary">
            Choose what happens to each fixture you organise. Leaving it automatic hands it to
            the first squad that accepted, or calls it off if nobody accepted.
          </ThemedText>
          {organizerFixtures.map((match) => {
            const choice = fixtureChoices[match.id] ?? 'automatic';
            const acceptedSquads = [
              ...(match.homeSquadResponse?.status === 'accepted' ? [match.squad] : []),
              ...(match.awaySquad && match.opponentResponse?.status === 'accepted'
                ? [match.awaySquad]
                : []),
            ];
            return (
              <View key={match.id} style={[styles.fixture, { borderColor: theme.border }]}>
                <ThemedText>
                  {match.squad.name}{match.awaySquad ? ` vs ${match.awaySquad.name}` : ''}
                </ThemedText>
                <ThemedText type="caption" themeColor="textSecondary">{match.venue.name}</ThemedText>
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ selected: choice === 'automatic' }}
                  onPress={() => setFixtureChoices((current) => ({
                    ...current, [match.id]: 'automatic',
                  }))}
                >
                  <ThemedText themeColor={choice === 'automatic' ? 'primary' : 'textSecondary'}>
                    {choice === 'automatic' ? '●' : '○'} Decide automatically
                  </ThemedText>
                </Pressable>
                {acceptedSquads.map((squad) => (
                  <Pressable
                    key={squad.id}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: choice === squad.id }}
                    onPress={() => setFixtureChoices((current) => ({
                      ...current, [match.id]: squad.id,
                    }))}
                  >
                    <ThemedText themeColor={choice === squad.id ? 'primary' : 'textSecondary'}>
                      {choice === squad.id ? '●' : '○'} Hand to {squad.name}
                    </ThemedText>
                  </Pressable>
                ))}
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ selected: choice === 'cancel' }}
                  onPress={() => setFixtureChoices((current) => ({
                    ...current, [match.id]: 'cancel',
                  }))}
                >
                  <ThemedText themeColor={choice === 'cancel' ? 'warning' : 'textSecondary'}>
                    {choice === 'cancel' ? '●' : '○'} Call it off
                  </ThemedText>
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : null}

      {/*
        The acknowledgement is the gate, and it is not a spelling test. §5b decided the
        confirmation screen names the consequences; requiring somebody to type DELETE would add
        friction that reads as protection while protecting nothing this does not.
      */}
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: acknowledged }}
        accessibilityLabel="I understand this cannot be undone"
        onPress={() => setAcknowledged((current) => !current)}
        style={[styles.acknowledge, { borderColor: acknowledged ? theme.primary : theme.border }]}
      >
        <ThemedText themeColor={acknowledged ? 'primary' : 'textSecondary'}>
          {acknowledged ? '✓  ' : '    '}I understand this cannot be undone.
        </ThemedText>
      </Pressable>

      <ActionButton
        label={pending ? 'Deleting…' : 'Delete my account'}
        tone="danger"
        disabled={!canDelete(acknowledged, pending) || organizerFixtures === null || error !== null}
        onPress={() => { void remove(); }}
      />
      <ActionButton label="Keep my account" tone="secondary" onPress={() => router.back()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.two },
  consequence: { gap: Spacing.half },
  acknowledge: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.two },
  fixture: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.two, gap: Spacing.one },
});
